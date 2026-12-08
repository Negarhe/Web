# Homework 3 — HTTP Monitor

A browser dashboard built with plain HTML, CSS and JavaScript. No frontend libraries are required.

## Run locally

From the repository root, enter `hw3`. Install Node.js 24.18 or newer as specified in the assignment. In the first terminal run:

```sh
npx @stoplight/prism-cli mock http-monitor.yaml
```

In a second terminal, from the same directory:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. The API defaults to http://localhost:4010; edit config.js to point to the real backend in homework 4 (http://localhost:8080).

Register or log in using a valid username (3–32 ASCII letters, numbers or underscores) and password (8–64 characters). Prism returns contract examples and does not persist changes. Refresh may restore the example list. To test response errors, use Prism's Prefer status response mechanism or a browser network override.

## Features
Registration, login and logout, bearer authentication, URL list/create/settings update, daily UTC statistics with CSS bars, alerts, validation and request feedback. The frontend does not execute monitoring checks or generate alerts.

## AI disclosure
ChatGPT was used to generate the initial HTML, CSS, JavaScript and README from the assignment and OpenAPI contract. The student must review, understand, test and adapt the code before submission. No claim is made that the code was independently authored by the student.
