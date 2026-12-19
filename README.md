# Candy Off

This README is also available in [Brazilian Portuguese](README_pt-BR.md).

Candy Off is a Google Chrome extension that brings page blurring and Google Meet mirroring together in one popup. It uses plain HTML, CSS, and JavaScript and has no runtime dependencies.

The interface uses Brazilian Portuguese when Chrome is set to pt-BR. English is the default for all other browser locales.

![Candy Off popup in English with blur checkboxes and the strength slider](docs/images/candy-off-en.png)

## Installation

1. Download and extract the Chrome ZIP from [Releases](https://github.com/rramires/candy-off/releases). If you cloned the repository, use the `extension/` folder.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Open Chrome's extensions menu and pin **Candy Off** to the toolbar for easy access.

## Blurring content for recordings

- Open the popup on the tab you plan to record. Under **Form fields**, search for fields and check the ones you want to blur. The list starts unchecked on each new page. Use **Refresh list** if the page loads more fields.
- Use **Select on page** to blur other elements such as cards, images, or blocks of text. Hover over an element to see its outline and click to add it. Press **Alt + ↑** to move to the parent element or **Alt + ↓** to move back. Selected elements appear below **Select on page**, with their name or ID when available. Check or uncheck an item to turn its blur on or off. To remove the item from the list, click it again with **Select on page**.
- Use the **Blur strength** slider to set the radius from 1 to 14 px. It applies to both form fields and other selected elements. Reloading the page restores the maximum.
- Click **Finish setup** in the popup or **Done** on the page, or press **Esc** on the page. The outlines disappear and the blur stays in effect while you type or interact. Use **Clear all** to turn off every blur and keep selected elements in the list.

Blur is a visual effect on the main page of the current tab. Reloading the page or navigating to another document resets the selection. The effect does not reach into iframes, encapsulated component DOM, or browser UI such as autofill suggestions. The extension does not read or store the values you type and does not send data outside the browser.

## Google Meet mirroring

In the Meet tab, use **Mirror videos** to change the orientation of the videos displayed on the page. The change also appears if you capture that Meet tab or window. Meet continues sending the same camera stream. Your preference is saved locally.

## Licenses

The extension code is available under the [MIT License](LICENSE).

The brand and page picker use Lucide icons under the ISC License. [Candy Off](https://lucide.dev/icons/candy-off) · [Square Dashed Mouse Pointer](https://lucide.dev/icons/square-dashed-mouse-pointer) · [Bundled license](extension/icons/LICENSE.txt).
