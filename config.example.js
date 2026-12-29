// Copy this file to config.js and fill in your own Google Drive folder IDs.
// A folder ID is the last part of the folder's Drive URL.
window.SCANNER_CONFIG = {
  // Parent folder whose subfolders are the cookbook sections (each becomes a save button).
  cookbookFolderId: 'YOUR_COOKBOOK_FOLDER_ID',
  // Optional extra folder shown first, with its own footer text. Use null to leave it out.
  extraFolder: { id: 'YOUR_FOLDER_ID', title: 'My Recipes', footer: 'Recipes' },
  // Optional Google Doc of cocktail methods and their standard steps (see README). Use '' for the built-in list.
  methodsDocId: 'YOUR_METHODS_DOC_ID',
  // Optional Google Doc of handwriting corrections and style notes, sent to Claude with every scan. Use '' to skip.
  notesDocId: 'YOUR_NOTES_DOC_ID'
};
