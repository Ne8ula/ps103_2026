import {useEffect,useRef,useState} from 'react';
import './action-captions.css';

// Use source time so the browser follows the visible frame across trims, cuts and speed changes.
export function ActionCaptions({video, step, enabled, taskNumber, taskCount}) {
  const owned=useRef(null);
  const [caption,setCaption]=useState('');
  useEffect(()=>{
    const media=video.current;
    if(!media)return;
    if(owned.current?.media!==media){
      owned.current={media,track:media.addTextTrack('subtitles','Action captions','en')};
    }
    const {track}=owned.current;
    track.mode='hidden';
    const sync=()=>{
      const cue=track.activeCues?.[0];
      setCaption(cue?.getCueAsHTML().textContent||'');
    };
    const add=(start,end,text)=>{
      if(end<=start||!text?.trim())return;
      const cue=new VTTCue(start,end,text.replace(/&/g,'&amp;').replace(/</g,'&lt;'));
      track.addCue(cue);
    };
    let cursor=step.start;
    for(const part of [...(step.captions||[])].sort((a,b)=>a.start-b.start)){
      if(!part.caption?.trim()||part.end<=cursor||part.start>=step.end)continue;
      const start=Math.max(cursor,part.start),end=Math.min(step.end,part.end);
      if(end<=start)continue;
      add(cursor,start,step.title);
      add(start,end,part.caption);
      cursor=end;
    }
    add(cursor,step.end,step.title);
    track.mode=enabled?'hidden':'disabled';
    track.addEventListener('cuechange',sync);
    sync();
    return ()=>{
      track.removeEventListener('cuechange',sync);
      track.mode='hidden';
      for(const cue of Array.from(track.cues||[]))track.removeCue(cue);
      track.mode='disabled';
    };
  },[video,step,enabled]);
  if(!enabled||!caption)return null;
  return <div className="guide-cue" role="group" aria-label="Current action">
    <span className="guide-cue__task">Task {String(taskNumber).padStart(2,'0')} / {String(taskCount).padStart(2,'0')}</span>
    <span className="guide-cue__action" key={caption}>{caption}</span>
  </div>;
}
