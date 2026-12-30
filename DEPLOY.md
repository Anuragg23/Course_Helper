# Course Helper deployment lab

Use a clean clone of Anuragg23/Course_Helper on a new branch. Copy this directory's contents including dotfiles into the repository root. Replace app.js and models/coursemodel.js. Keep models/user.js, views, public and both npm manifests from GitHub. Merge ignore rules manually if you already have a .gitignore. Review git diff before committing.

## Local lab (WSL Ubuntu with Docker Desktop integration)

Install Git, Node 24, OpenSSL and Docker Desktop with Linux containers. No local MongoDB or npm install is needed. Run these from the project root.

```bash
docker version
docker compose version
node -v
test -e .env || printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" > .env
git check-ignore .env
docker compose up --build --wait
docker compose ps
curl -i http://127.0.0.1:8000/health
node smoke.mjs --restart
```

If you already have .env, add a unique random JWT_SECRET manually. Compose uses only that value. The smoke test creates two disposable users in the local database and restarts web. Use a fresh local database. Never run the test against production. Visit /Home to sign up, then log in. The root URL is the Add Course form after login. Inspect /all and /tech. Test edit, description, delete confirmation and logout.

## What to watch

1. Docker reads the final dot in docker build -t course-helper . as the build context. The allowlist in .dockerignore excludes your local secrets and Windows binaries. The first stage installs locked dependencies with npm ci. The second keeps the runtime and Linux dependencies without the compiler. Editing only app.js allows Docker to reuse the npm layer.
2. Compose creates a network and resolves mongo to the database container. From inside web, localhost means web itself. Try docker compose exec web node -e "require('dns').lookup('mongo',console.log)" to see the IP. MongoDB has no published host port and no authentication in this local lab. Keep it isolated.
3. To explore port mapping, change only the first 8000 in 127.0.0.1:8000:8000 to 9000 and run docker compose up -d. Visit port 9000. Restore the mapping before running smoke.mjs.
4. Create a course manually. Run docker compose down and docker compose up --wait. Log in again and find the course. The named volume survives container replacement. Adding -v to down deletes the database volume.
5. Run docker compose logs -f web to watch startup. Ctrl+C leaves detached services running. Rebuild with docker compose up --build --wait after edits. Stop with docker compose down.

## Publish a demo

Use git status --short and git diff. Confirm that .env is ignored and never stage it. Push the branch, wait for Docker checks in Actions, review the pull request and merge to main. Enable branch protections if you want to require this check.

Create a fresh MongoDB Atlas cluster and a database user restricted to readWrite on course_helper. Choose Drivers and copy the Node connection URI. Put /course_helper before the query string and URL-encode special characters in the credentials. Local accounts and courses are separate. Existing records without owner stay hidden. Back up old data and explicitly map verified owners before migrating. Duplicate usernames prevent the unique index from being built.

On Render create a Web Service linked to main, root directory blank, Docker runtime, Dockerfile at ./Dockerfile, no start-command override. Review price and region before creating. Set the health path to /health. Set MONGO_URL to the Atlas URI and JWT_SECRET to a new 64-character random hex string. Leave COOKIE_SECURE unset (HTTPS default). Render supplies PORT. Use the service's Connect menu to find outbound ranges, add them in Atlas Network Access and redeploy if the initial connection failed. Avoid unrestricted network access. Enable automatic deploys after CI passes if available.

Check /health and /Home over HTTPS. Use two fresh demo accounts in separate browser profiles to verify isolation, then redeploy and check persistence. Inspect logs for failures. To roll back, redeploy a known working safe commit or revert the bad change via a reviewed PR. Database changes need a separate backup and recovery plan. Do not restore the old public JWT key.

## Troubleshooting and follow-up

- No Docker server in docker version means start Docker Desktop and enable your WSL distro.
- npm ci lock mismatch means reconcile package.json with package-lock.json locally, review both and rebuild. Run npm audit --omit=dev and review fixes before public use.
- Missing view means check capitalization on Linux, including Home.ejs and Description.ejs.
- MongoServerSelectionError usually means Atlas network rules, DNS, or URI. Check credentials and database permissions for authentication errors. Never share full URIs or secrets in logs.
- Login redirect loop on local HTTP means check COOKIE_SECURE=false in local Compose and avoid switching between localhost and 127.0.0.1.
- Treat this as a demo. Before opening registration widely add login/signup rate limits, CSRF tokens for mutations, POST logout, security headers, dependency updates, backups and monitoring. Review templates for untrusted HTML and image URLs. The new password minimum is eight characters. JWTs expire after eight hours. Logout clears the browser cookie, but does not revoke copied tokens.
