# PDF Collector

A client-side JavaScript application that collects PDF files from subdirectories, renames them sequentially, and generates a ZIP file with a bidirectional mapping.

## Features

- Select a directory containing subdirectories with PDF files
- Automatically collects all PDF files from subdirectories
- Renames PDFs sequentially (1.pdf, 2.pdf, 3.pdf, etc.)
- Generates a ZIP file with all renamed PDFs
- Creates a bidirectional JSON mapping file showing:
  - Forward mapping: sequential number → original subdirectory name
  - Reverse mapping: original subdirectory name → sequential number
- Works entirely in the browser (no server uploads)
- Progress tracking during processing

## Requirements

- Modern browser with File System Access API support:
  - Chrome 86+
  - Edge 86+
  - Opera 72+
  - NOT supported in Firefox or Safari (as of 2024)

## Usage

1. Open `index.html` in a supported browser (Chrome or Edge recommended)
2. Click "Select Directory" and choose a folder containing subdirectories
3. Each subdirectory should contain one PDF file
4. Wait for processing to complete
5. Download the ZIP file with sequentially renamed PDFs
6. Download the mapping file to see the original subdirectory names

## File Structure

```
AutoGrade/
├── index.html      # Main HTML interface
├── style.css       # Styling
├── app.js          # Application logic
├── README.md       # This file
└── (generated files)
    ├── pdfs.zip    # ZIP file with renamed PDFs
    └── mapping.json # Bidirectional mapping file
```

## Mapping File Format

The mapping file (`mapping.json`) contains:

```json
{
  "forward": {
    "1": "subdirectory_name_1",
    "2": "subdirectory_name_2",
    "3": "subdirectory_name_3"
  },
  "reverse": {
    "subdirectory_name_1": "1",
    "subdirectory_name_2": "2",
    "subdirectory_name_3": "3"
  },
  "metadata": {
    "totalFiles": 3,
    "generatedAt": "2024-01-15T10:30:00.000Z",
    "description": "Bidirectional mapping between sequential numbers and original subdirectory names"
  }
}
```

## How It Works

1. **Directory Selection**: Uses a directory file input so Chromium does not filter files with unusual path characters
2. **Subdirectory Scanning**: Recursively scans the selected directory for subdirectories
3. **PDF Collection**: Finds PDF files in each subdirectory (alphabetically sorted)
4. **Sequential Renaming**: Assigns sequential numbers (1, 2, 3, etc.) to each PDF based on subdirectory order
5. **ZIP Generation**: Creates a ZIP file with all PDFs renamed to their sequential names
6. **Mapping Creation**: Generates a JSON file with bidirectional mappings
7. **Download**: Allows downloading both the ZIP and mapping files

## Browser Compatibility

This application requires the File System Access API, which is currently supported in:
- Chrome 86+
- Edge 86+
- Opera 72+

Not supported in:
- Firefox
- Safari
- Internet Explorer

## Privacy

This application works entirely client-side. No files are uploaded to any server. All processing happens in your browser.

## Tests

Run the automated browser tests from PowerShell:

```powershell
.\tests\run-tests.ps1
```

The tests exercise the complete directory-processing flow, including a PDF
named `‎⁨שאלה 1⁩.pdf` with the exact LRM, FSI, and PDI Unicode characters.

## License

MIT
