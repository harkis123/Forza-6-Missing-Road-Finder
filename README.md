# Forza 6 Missing Road Finder

[Open the road finder](https://harkis123.github.io/Forza-6-Missing-Road-Finder/) · [Download a release](https://github.com/harkis123/Forza-6-Missing-Road-Finder/releases/latest)

Spot possible undriven roads on a Forza Horizon map. The app runs in your browser and does not upload images or store a copy of your screen. The first map is an **illustration with five sample gaps**.

![Sample map with five possible missing sections](preview.png)

## What changed in 2.0.1

The original automatic calibration could mark large areas of snow or terrain. It now keeps the standard grey when the image lacks a clear colour peak. On ambiguous captures the shape filter looks for a consistent centre or a continuation onto a visible road. Short diagonal spurs are checked along their own axis.

The 2.0.1 test used seven public screenshots, including [a small grey spur beside the cursor](https://www.reddit.com/r/ForzaHorizon6/comments/1thcjnf/this_is_how_small_the_last_road_discovery_can_be/). The spur appeared among two candidates. This is a spot check. Screenshots with no matches can still contain missing roads. Try a close, uncompressed map without regional shading. Manually picking a colour bypasses the extra automatic confidence filter.

## Scan your map

1. Hide as many icons as possible in the game and take a screenshot of the map. On Xbox, use Xbox + Y. On PlayStation, use Create or Share. Transfer the capture to your device.
2. Select **Open screenshot**, drop a file on the page or paste an image. You can switch platform tips without losing your map.
3. Choose **Next road** to zoom to a candidate. Use the arrows to go through the list. Drag, pinch or scroll to move around. **Fit** restores the whole map and **1:1** shows one image pixel per CSS pixel.
4. Choose **Compare** and move the divider to review the original on the left. **Save PNG** exports the entire highlighted map without the divider or focus box.

## Improve a scan

- **Auto calibration** estimates a common grey from narrow strips and adjusts tolerance for compression and brightness. It uses the colours the browser decodes. HDR tone mapping and colour profiles can change them. Try an SDR capture if colours look washed out.
- **Pick colour from map** samples the original screenshot. Click near the centre of an undriven road. Adjust tolerance if the highlighted line breaks up or unrelated shapes light up. Changing the colour or tolerance switches off calibration.
- **Smart detection** filters colour matches by connectivity, width and shape. Disable it for classic colour-only highlights, including very small gaps. The counter always describes the shape-filtered candidates.
- **Desaturate map** makes the highlight easier to see. Change **Highlight** to suit your display.

The count is an estimate. A junction can merge several roads, an icon can split one road, and lettering may look like a short road. The app has no access to the game's save or completion count. Very short segments under six pixels can disappear from the smart view.

## Join overlapping screenshots

Open the first screenshot, choose **Add tile**, then select a second screenshot at the same map zoom and orientation. Click the same landmark in both images, such as a junction. The second image covers the overlap. Repeat to extend the map. Use **Cancel** or Escape before the second click to back out. Images, live frames and combined maps are limited to 12 megapixels and 8192 px on each side.

## PC live view

Select **PC → Share screen** and choose the game window. The live WebGL2 view highlights matching colours. Set the preferred capture limit between 0.1 and 30 fps. The status shows the measured processing rate, which depends on how often the browser delivers new frames.

**Pause** holds the preview while sharing continues. **Stop sharing** returns to the previous image. **Freeze & scan** ends sharing and scans the original frame for candidate sections. Live capture requires a compatible desktop browser and HTTPS or localhost.

## Run locally

Serve the directory over HTTP. Opening the HTML file directly can block JavaScript modules.

```sh
python -m http.server 8000
```

Open [localhost](http://localhost:8000/). The app has no runtime package dependencies. It caches the application files for offline use after a successful first load. Screenshots exist in memory until you replace them or close the page. Only the PNGs you save are kept. Browser support for clipboard, screen sharing and offline storage varies.

## Tests

Use Node.js 24 and a Chromium-based browser. Playwright Core is a development dependency. Set `BROWSER_PATH` to the browser executable.

```sh
npm ci --ignore-scripts
npm test
BROWSER_PATH=/usr/bin/google-chrome npm run test:browser
```

The browser tests use generated images and a synthetic screen stream. They cover screenshot navigation, colour sampling, stitching, export, cancellation, frame rate measurement, offline use and the mobile layout. When changing the offline shell, update the file list and cache version in `sw.js`.

Personal fan project. No warranty or support guarantees.
