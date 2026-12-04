import {
  AudioSample, AudioSampleSink, AudioSampleSource, BufferTarget, Input, MP4,
  Mp4OutputFormat, Output, UrlSource, VideoSampleSink, VideoSampleSource, WebMOutputFormat,
  getFirstEncodableAudioCodec, getFirstEncodableVideoCodec,
} from 'mediabunny';

// Both the sample and the pipeline's ingest stage provide normalized MP4 footage.
async function encode({url, clips}) {
  const input = new Input({formats: [MP4], source: new UrlSource(url, {getRetryDelay: () => null})});
  try {
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    if (!video || !await video.canDecode() || (audio && !await audio.canDecode())) {
      throw new Error('This browser cannot decode the recording for export. Try a current desktop browser.');
    }
    const width = await video.getCodedWidth(), height = await video.getCodedHeight();
    const stats = await video.computePacketStats(120);
    const fps = Math.min(60, Math.max(1, stats.averagePacketRate || 30));
    const bitrate = Math.round(Math.max(500000, width * height * fps * 0.18));
    const videoCodec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], {width, height, bitrate});
    if (!videoCodec) throw new Error('Video encoding is unavailable in this browser. Try a current desktop browser.');
    const mp4 = videoCodec === 'avc';
    const output = new Output({format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget()});
    const picture = new VideoSampleSource({codec: videoCodec, bitrate});
    output.addVideoTrack(picture, {rotation: await video.getRotation()});
    const frames = new VideoSampleSink(video);
    let sound, samples, channels, rate;
    if (audio) {
      channels = await audio.getNumberOfChannels();
      rate = await audio.getSampleRate();
      const codec = await getFirstEncodableAudioCodec(mp4 ? ['aac', 'opus'] : ['opus'], {numberOfChannels: channels, sampleRate: rate, bitrate: 128000});
      if (!codec) throw new Error('This browser cannot encode the recording’s audio. Try a current desktop browser.');
      sound = new AudioSampleSource({codec, bitrate: 128000});
      samples = new AudioSampleSink(audio);
      output.addAudioTrack(sound);
    }
    await output.start();
    const total = clips.reduce((sum, clip) => sum + (clip.end - clip.start) / clip.speed, 0);
    let offset = 0, progress = -1;
    for (const clip of clips) {
      const duration = (clip.end - clip.start) / clip.speed;
      // Space frames on the edited clock so fast sections skip source frames.
      function* timestamps() {
        for (let i = 0; i / fps < duration - 1e-9; i++) yield clip.start + i / fps * clip.speed;
      }
      async function writePicture() {
        let i = 0;
        for await (const frame of frames.samplesAtTimestamps(timestamps())) {
          if (!frame) throw new Error('A frame is missing from the selected footage.');
          try {
            const at = i++ / fps;
            frame.setTimestamp(offset + at);
            frame.setDuration(Math.min(1 / fps, duration - at));
            await picture.add(frame);
            const percent = Math.floor((offset + at) / total * 100);
            if (percent !== progress) self.postMessage({progress: progress = percent});
          } finally { frame.close(); }
        }
      }
      await Promise.all([writePicture(), sound && writeAudio(samples, sound, clip, offset, duration, rate, channels)]);
      offset += duration;
    }
    picture.close();
    sound?.close();
    await output.finalize();
    const buffer = output.target.buffer;
    self.postMessage({buffer, extension: mp4 ? 'mp4' : 'webm'}, [buffer]);
  } finally { input.dispose(); }
}

// Keep original speech at normal speed. The preview mutes sped-up sections.
async function writeAudio(sink, source, clip, offset, duration, rate, channels) {
  const first = Math.round(offset * rate), last = Math.round((offset + duration) * rate);
  let cursor = first;
  async function append(data) {
    const sample = new AudioSample({data, format: 'f32', numberOfChannels: channels, sampleRate: rate, timestamp: cursor / rate});
    try { await source.add(sample); } finally { sample.close(); }
    cursor += data.length / channels;
  }
  async function pad(to) {
    while (cursor < to) await append(new Float32Array(Math.min(rate, to - cursor) * channels));
  }
  if (clip.speed === 1) {
    for await (const sample of sink.samples(clip.start, clip.end)) {
      try {
        const at = first + Math.round((sample.timestamp - clip.start) * rate);
        await pad(Math.min(last, at));
        const skip = Math.max(0, cursor - at);
        const count = Math.min(sample.numberOfFrames - skip, last - cursor);
        if (count > 0) {
          const data = new Float32Array(count * channels);
          sample.copyTo(data, {format: 'f32', planeIndex: 0, frameOffset: skip, frameCount: count});
          await append(data);
        }
      } finally { sample.close(); }
    }
  }
  await pad(last);
}

self.onmessage = async ({data}) => {
  try { await encode(data); }
  catch (error) { self.postMessage({error: error.message || 'Could not export the selected footage.'}); }
};
