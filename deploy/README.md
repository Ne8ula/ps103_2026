# Run an invited BenchMate workspace

The public Pages site plays the recorded course. The private workspace serves Studio, Bench and the Python API together. Each invite has a separate server-side project directory. Anyone who holds an invite password can use that account. Share a separate password with each invited expert.

## Start the server

1. Download **benchmate-invited-server** from a successful [Publish BenchMate demo run](https://github.com/Ne8ula/ps103_2026/actions/workflows/demo.yml). Extract it on an always-on computer or VM with Docker. Use the extracted folder as the working directory.
2. Outside that folder, create a host-only environment file readable by the service administrator. Set `GEMINI_API_KEY` (or `OPENAI_API_KEY`) and `BENCHMATE_INVITES`. The invites value is a one-line JSON object such as `{"alex":"<password from password manager>","eva":"<different password>"}`. Replace the placeholders. Apply a provider usage limit appropriate for the demo.
3. Build and start the service. Supply the actual environment-file path. The volume keeps uploaded projects across container replacements.

```sh
docker build -f deploy/Dockerfile -t benchmate-invited .
docker run -d --name benchmate-invited --restart unless-stopped --env-file /private/benchmate.env -p 127.0.0.1:8080:8080 -v benchmate-data:/data benchmate-invited
```

4. Open `http://127.0.0.1:8080/demo/` on the server and sign in with an invite name and password. For remote access, connect a named [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) or an existing HTTPS reverse proxy to `http://127.0.0.1:8080`. Share the HTTPS address with the invitees. Keep the model key in the server's environment.
5. To show the invite link on the public role picker, set the GitHub Actions **variable** `BENCHMATE_INVITED_STUDIO_URL` to the HTTPS address with `/demo/` and run **Publish BenchMate demo**. Only the address is public.

## Updates

Every push to `main` deploys the public demo and builds a matching server download. For a self-hosted update, build the latest download, stop and remove the old container, then run the start command again with the same volume and private environment file. The machine owner controls when that private service restarts. Changing or revoking an invitation also takes effect on container replacement. The four recorded chat examples on Pages work independently of this machine.
