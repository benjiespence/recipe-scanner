# Recipe Scanner

A phone-friendly app that turns a photo of any recipe into a formatted Word document and saves it to Google Drive.

I built it to digitize handwritten and printed recipes into my family cookbook's standard format without retyping them.

## What it does

1. **Capture.** Take photos with the phone's camera (a live camera view, since file-picker `capture` is ignored in sandboxed frames) or choose existing pictures. Multi-page recipes are supported.
2. **Crop.** Each photo has a Crop button that opens a full-screen, touch-friendly cropper, so text that isn't part of the recipe never reaches Claude. The original is kept, so a photo can be re-cropped.
3. **Read.** Claude vision reads the photos and returns the recipe as structured JSON: title, yield, note, ingredients, tools, and steps.
4. **Review.** Every field is editable before saving, so a misread line is easy to fix. An ingredient line ending in ":" becomes a subheading. Amounts are shown metric first with imperial in parentheses (grams for weight, ml for volume at 30 ml per ounce). Amounts the app converted are marked [[like this]] and print in red. If a cocktail has no instructions, the app asks how it is made and fills in standard steps. The methods and steps come from a Google Doc you can edit (set `methodsDocId` in config.js; the app falls back to a built-in list). Each method name is on its own line with steps below it starting with "- ", and a `{garnish}` line marks where the garnish step goes. The app writes that step from ingredient lines marked "for garnish", or leaves it out. Before each scan the app also reads an optional notes Doc (`notesDocId`) of handwriting corrections and style rules learned from past edits. Each saved .docx keeps what Claude first read in a hidden custom XML part, so later edits can be compared with it.
5. **Build.** The app fills a Word template in the browser (JSZip and DOM edits on `word/document.xml`), splitting ingredients into two columns and numbering steps with hanging indents.
6. **Save.** It lists the cookbook's section folders from Google Drive, sets the page footer from the chosen section, and saves the `.docx` there through a Google Drive MCP connector.

## What it demonstrates

- Vision input and structured output: a prompt that asks for JSON in a fixed shape, then validates it before use
- Human-in-the-loop review of AI output before anything is saved
- Tool use through the Model Context Protocol (MCP): searching folders and creating files in Google Drive
- Generating Office Open XML (`.docx`) files entirely in the browser
- Handling device limits: live camera through `getUserMedia`, with a clear fallback when the camera isn't available

## How it runs

The app runs as a Claude artifact. It calls Claude through the claude.ai artifact runtime for vision, and reaches Google Drive through the user's connected Drive connector. Opened directly in a browser, it can't read photos or save files.

## Setup

1. Copy `config.example.js` to `config.js`.
2. Fill in your own Google Drive folder IDs. (`config.js` is not committed.)

## Files

| File | Purpose |
|---|---|
| `index.html` | The app: photo capture, Claude vision prompt, review form, and Drive folder picker |
| `builder.js` | Fills the Word template from a recipe object and returns the `.docx` |
| `template.js` | The cookbook Word template, embedded as base64 (placeholder text only) |
| `camera.js` | Live camera capture with `getUserMedia` |
| `crop.js` | Full-screen photo cropper with corner and edge handles (pointer events) |
| `units.js` | Unit conversion and normalizing for ingredients, and °F formatting for temperatures |
| `config.example.js` | Sample settings for your Drive folders |

## Built with

- HTML, CSS, and JavaScript (no frameworks)
- JSZip 3.10.1
- Claude (vision and structured output) and the Google Drive MCP connector, via the claude.ai artifact runtime
- Claude Code
