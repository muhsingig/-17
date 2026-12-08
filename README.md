# Kaizad Contractor — a ride through South Bombay

A 3D scroll-driven portfolio for a **hypothetical** creative developer. You ride a scooter in third person through a stylised South Bombay. Each landmark is a section of the portfolio. It's modelled on the idea behind Sébastien Lempens' scooter-ride portfolio, but every model, word and sound here is original and built from code. There are no downloaded assets.

## The route

| Stop | Where | Section |
| --- | --- | --- |
| 01 | Apollo Bunder: jetty, then through the Gateway arch, past the Taj | Hello |
| 02 | Kala Ghoda: the black horse | About |
| 03 | Fort: Rajabai Clock Tower, High Court, Oval Maidan cricket | What I do |
| 04 | Over the Back Bay: the monsoon lifts the scooter into the clouds | Selected work (6 posters, click to open) |
| 05 | Marine Drive at sunset → dusk: art deco row, tetrapods, wall-sitters, Chowpatty stalls | Experience · Recognition · Kind words |
| 06 | Nariman Point at night: crane up over the Queen's Necklace, "MILTE HAIN" sign | Contact |

Time of day moves from golden hour to night as you ride. Windows, street lamps and the necklace light up as it gets dark.

## Run it

```
python serve.py
```
Then open http://localhost:5317. It needs to be served over http, because ES modules won't load from `file://`. Three.js and the fonts come from CDNs, so you need to be online.

## Controls

Scroll, swipe, or hold **↑ / W** to ride, and **↓** to go back. **← →** weaves. **H** sounds the horn. The **Auto-ride** chip cruises the route for you. The red **Route 1** button opens the BEST bus route board, so you can jump to any stop.

## Make it someone real

Everything personal is in **`js/data.js`**: the name, the copy for every section, the projects, experience, recognition, testimonials, email and socials. The project posters are drawn in code, in `js/posters.js` (`ART`). Swap one for real imagery by drawing an image onto the canvas.

All names, clients, numbers and the email address are placeholders.

## Files

- `js/route.js`: the island outline, Back Bay arc, ride path and monsoon lift
- `js/world.js`: sky, sea, land, roads, instanced city, landmarks, Marine Drive, people, boats, gulls, clouds and rain
- `js/vehicles.js`: the scooter and rider, kaali-peeli taxis and BEST double-deckers
- `js/posters.js`: the project posters and the 3D panels in the clouds
- `js/audio.js`: the generative score (drone and a Raag Bhupali pad with plucks), plus engine, sea, rain and horns
- `js/main.js`: renderer, time of day, camera rig, input and UI
- `css/style.css`, `index.html`: HUD, cards, route board and project modal
