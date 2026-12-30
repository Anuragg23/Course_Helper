# Course Helper

[Open the live demo](https://course-helper-iitk.onrender.com/Home) · [Service health](https://course-helper-iitk.onrender.com/health) · [Docker checks](https://github.com/Anuragg23/Course_Helper/actions/workflows/docker.yml)

Course Helper lets students keep a private list of courses. Record a course code, credits, description and image, then browse all courses or filter by Tech, Non-Tech and Others. Each account can view, edit and delete its own records.

The free demo may take a minute to wake up. Use sample data and a unique password.

## Architecture

```mermaid
flowchart TD
  Browser[Browser] -->|HTTPS| Web[Express on Render]
  Web -->|HTML| Browser
  Web --> EJS[EJS templates]
  Web -->|Mongoose| DB[(MongoDB Atlas)]
```

Express renders the pages on the server. The app hashes passwords with bcrypt and stores an eight-hour JWT in an HTTP-only cookie. Course queries check the signed-in user's ID. The app connects to MongoDB and creates a unique username index before listening for requests.

## Run locally

Install Git and Docker with Compose. Run the following in PowerShell.

```powershell
git clone https://github.com/Anuragg23/Course_Helper.git
cd Course_Helper
if (!(Test-Path .env)) {
    $secret = docker run --rm node:24-bookworm-slim node -p "require('crypto').randomBytes(32).toString('hex')"
    if ($LASTEXITCODE -ne 0) { throw "Secret generation failed" }
    "JWT_SECRET=$secret" | Set-Content .env -Encoding ascii
}
docker compose up --build --wait
Invoke-RestMethod http://127.0.0.1:8000/health
```

Open [Course Helper locally](http://127.0.0.1:8000/Home). Sign up, log in, and choose **Add Course**. Local accounts are separate from the hosted demo.

Compose starts Node.js 24 and MongoDB 8.0. Only the web port is published, on the loopback interface. MongoDB stores data in a named volume. Use `docker compose logs web` for startup errors and `docker compose down` to stop both containers. Adding `-v` deletes the database volume.

## Tests

With the local stack running and Node.js 24 installed on the host, run the following.

```powershell
node smoke.mjs --restart
```

The test creates two local users and checks sign-in, course creation, isolation between accounts, editing, deletion and persistence across a web container restart. It leaves the two test accounts in the local database. Use a disposable database for repeated runs.

GitHub Actions runs the Docker checks workflow on pushes and pull requests. The workflow builds the image, waits for both containers to become healthy, runs the tests and tears down the stack.

## Deployment

Render builds the root Dockerfile. The first stage installs dependencies from the lockfile. The runtime stage runs the server as the unprivileged Node user. Configure the service health path as `/health`. It returns HTTP 200 when Mongoose reports a connected state and 503 otherwise.

| Setting | Hosted service |
| --- | --- |
| MONGO_URL | Atlas driver URI for the course_helper database |
| JWT_SECRET | A fresh random secret of at least 32 characters |
| PORT | Provided by Render |
| COOKIE_SECURE | Leave unset for HTTPS. Local Compose overrides it for HTTP. |

Keep credentials in the hosting dashboard. Restrict the database user to read and write access on `course_helper`. Allow the Render service's outbound ranges in the Atlas project. Never commit `.env`.

For deployment troubleshooting, check the deployed commit, the Render startup logs and the health endpoint. Review dependency advisories with `npm audit --omit=dev` and rerun the Docker checks after updating the lockfile.
