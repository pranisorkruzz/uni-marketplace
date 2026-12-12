# Task: Show me how the college admin page gets built after login

I'm a complete beginner. My app is at http://localhost:3001/college-admin

**What I don't understand:** After the college admin logs in, which file and which code run, and how do the nav bar options and everything else appear on that page?

## 1. Set up

I use more than one AI coding harness. If the frontend-design skill isn't already in this project, run this from the project root, then read its SKILL.md:

```bash
npx -y skills add https://github.com/anthropics/skills --skill frontend-design -a universal -a claude-code -y
```

Tell me which files it added, and don't commit them.

## 2. Explain it to me first

- Trace the real code from the Login button to the finished page. Don't guess, and don't change source code.
- Check the login request, where the session or token is saved, the redirect, the route, the role check, the layout, the nav bar and the data requests. Skip any that don't exist.
- In chat, explain it in at most 8 short numbered steps: what triggers it, the file, the function and what happens next.
- List each nav bar option with the file it comes from and the file it opens.
- Stop and wait until I say I understand. If I don't, explain it more simply.

## 3. Then build the visual

- Create `explanation/visualization.html` from scratch
- Use Three.js from a CDN (ES modules, import map, pinned version). Don't use GSAP or install anything in my app.
- Show the approved steps as a simple 3D flow from left to right, one block per step, connected by arrows.
- A glowing dot travels along the arrow to show what gets passed.
- Next, Back and Replay buttons. Highlight only the current step and dim the rest.
- A flat text panel shows: what triggered this, file path, function, the key line of code and one plain sentence.
- In the last steps, show a simple picture of the admin page appearing part by part (nav bar, then content), each labelled with its file.
- Smooth, simple camera movement. No spinning, long paragraphs or extra decoration.
- Explain every technical word in plain English.

## 4. Check and deliver

1. Run it on a local server, on a different port from my app.
2. Have one GPT 6 Luna High subagent compare it with the real code, click every button and take screenshots to check that the text is readable and nothing overlaps. If you need login details, ask me.
3. Fix what it finds.
4. Keep the server running, then give me the URL and a short summary.
