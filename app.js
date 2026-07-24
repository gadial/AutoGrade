// Global variables to store generated files
let generatedZip = null;
let generatedMapping = null;
let pdfMapping = {}; // Stores the mapping between original names and sequential numbers

// DOM Elements
const selectDirBtn = document.getElementById('selectDirBtn');
const directoryInput = document.getElementById('directoryInput');
const selectedDirEl = document.getElementById('selectedDir');
const statusSection = document.getElementById('statusSection');
const statusMessage = document.getElementById('statusMessage');
const progressBar = document.getElementById('progressBar');
const progressFill = document.getElementById('progressFill');
const resultsSection = document.getElementById('resultsSection');
const downloadZipBtn = document.getElementById('downloadZipBtn');
const downloadMappingBtn = document.getElementById('downloadMappingBtn');
const zipInfo = document.getElementById('zipInfo');
const mappingInfo = document.getElementById('mappingInfo');
const errorSection = document.getElementById('errorSection');
const errorMessage = document.getElementById('errorMessage');

// Event Listeners
selectDirBtn.addEventListener('click', handleDirectorySelect);
directoryInput.addEventListener('change', handleDirectoryInputChange);
downloadZipBtn.addEventListener('click', downloadZip);
downloadMappingBtn.addEventListener('click', downloadMapping);

/**
 * Handle directory selection
 */
function handleDirectorySelect() {
    // Chromium filters some names from FileSystemDirectoryHandle iteration.
    // The directory input returns the selected files through the File API.
    directoryInput.value = '';
    directoryInput.click();
}

async function handleDirectoryInputChange(event) {
    try {
        resetUI();
        statusSection.classList.remove('hidden');

        const files = Array.from(event.target.files || []);
        if (files.length === 0) {
            throw new Error('No files found in the selected directory');
        }

        const rootName = getRelativePathParts(files[0])[0] || 'directory';
        updateStatus(`Selected: ${rootName}`, 10);
        selectedDirEl.textContent = `Selected: ${rootName}`;

        await processFileList(files);
    } catch (error) {
        console.error('Error:', error);
        showError(error.message || 'An error occurred while selecting the directory');
    }
}

async function processFileList(files) {
    updateStatus('Scanning subdirectories...', 20);

    const filesBySubdirectory = new Map();
    for (const file of files) {
        const pathParts = getRelativePathParts(file);
        if (pathParts.length < 3) {
            continue;
        }

        const subdirectoryName = pathParts[1];
        if (!filesBySubdirectory.has(subdirectoryName)) {
            filesBySubdirectory.set(subdirectoryName, []);
        }
        filesBySubdirectory.get(subdirectoryName).push(file);
    }

    const subdirectoryNames = Array.from(filesBySubdirectory.keys())
        .sort((a, b) => a.localeCompare(b));

    if (subdirectoryNames.length === 0) {
        throw new Error('No subdirectories found in the selected directory');
    }

    updateStatus(`Found ${subdirectoryNames.length} subdirectories`, 30);
    updateStatus('Collecting PDF files...', 40);

    const pdfFiles = [];
    pdfMapping = { forward: {}, reverse: {} };

    for (let i = 0; i < subdirectoryNames.length; i++) {
        const subdirectoryName = subdirectoryNames[i];
        const progress = 40 + (i / subdirectoryNames.length) * 40;
        updateStatus(`Scanning: ${subdirectoryName}`, progress);

        const pdf = await findPDFInFiles(filesBySubdirectory.get(subdirectoryName));
        if (!pdf) {
            continue;
        }

        pdfFiles.push({
            originalDir: subdirectoryName,
            file: pdf,
            sequentialName: `${pdfFiles.length + 1}.pdf`
        });

        const seqNum = pdfFiles.length.toString();
        pdfMapping.forward[seqNum] = subdirectoryName;
        pdfMapping.reverse[subdirectoryName] = seqNum;
    }

    if (pdfFiles.length === 0) {
        throw new Error('No PDF files found in any subdirectory');
    }

    updateStatus(`Found ${pdfFiles.length} PDF files`, 85);
    updateStatus('Generating ZIP file...', 90);
    generatedZip = await generateZipFile(pdfFiles);
    updateStatus('Generating mapping file...', 95);
    generatedMapping = generateMappingFile();
    updateStatus('Complete!', 100);
    showResults(pdfFiles.length);
}

function getRelativePathParts(file) {
    return (file.webkitRelativePath || file.name)
        .split('/')
        .filter(Boolean);
}

async function findPDFInFiles(files) {
    for (const file of files) {
        if (isPDFFileName(file.name) || await blobHasPDFSignature(file)) {
            return file;
        }
    }
    return null;
}

/**
 * Process the selected directory
 */
async function processDirectory(dirHandle) {
    try {
        updateStatus('Scanning subdirectories...', 20);
        
        // Get all subdirectories
        const subdirs = [];
        for await (const entry of dirHandle.values()) {
            if (entry.kind === 'directory') {
                subdirs.push(entry);
            }
        }

        if (subdirs.length === 0) {
            throw new Error('No subdirectories found in the selected directory');
        }

        updateStatus(`Found ${subdirs.length} subdirectories`, 30);

        // Sort subdirectories alphabetically for consistent ordering
        subdirs.sort((a, b) => a.name.localeCompare(b.name));

        // Find PDF files in each subdirectory
        updateStatus('Collecting PDF files...', 40);
        const pdfFiles = [];
        pdfMapping = { forward: {}, reverse: {} };

        for (let i = 0; i < subdirs.length; i++) {
            const subdir = subdirs[i];
            const progress = 40 + (i / subdirs.length) * 40;
            updateStatus(`Scanning: ${subdir.name}`, progress);

            const pdfHandle = await findPDFInDirectory(subdir);
            
            if (pdfHandle) {
                pdfFiles.push({
                    originalDir: subdir.name,
                    fileHandle: pdfHandle,
                    sequentialName: `${pdfFiles.length + 1}.pdf`
                });

                // Update mapping
                const seqNum = pdfFiles.length.toString();
                pdfMapping.forward[seqNum] = subdir.name;
                pdfMapping.reverse[subdir.name] = seqNum;
            }
        }

        if (pdfFiles.length === 0) {
            throw new Error('No PDF files found in any subdirectory');
        }

        updateStatus(`Found ${pdfFiles.length} PDF files`, 85);

        // Generate ZIP file
        updateStatus('Generating ZIP file...', 90);
        generatedZip = await generateZipFile(pdfFiles);

        // Generate mapping file
        updateStatus('Generating mapping file...', 95);
        generatedMapping = generateMappingFile();

        // Show results
        updateStatus('Complete!', 100);
        showResults(pdfFiles.length);

    } catch (error) {
        console.error('Error processing directory:', error);
        showError(error.message || 'An error occurred while processing the directory');
    }
}

/**
 * Find a PDF file in a directory
 */
async function findPDFInDirectory(dirHandle) {
    for await (const entry of dirHandle.values()) {
        if (entry.kind !== 'file') {
            continue;
        }

        if (isPDFFileName(entry.name) || await hasPDFSignature(entry)) {
            return entry;
        }
    }
    return null;
}

/**
 * Check a filename for a PDF extension while ignoring invisible Unicode
 * bidirectional formatting characters. File explorers may add or preserve these
 * characters around right-to-left names (for example FSI/PDI), including after
 * the visible extension.
 */
function isPDFFileName(fileName) {
    const bidiFormattingCharacters =
        /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
    const comparableName = fileName
        .normalize('NFKC')
        .replace(bidiFormattingCharacters, '');

    return comparableName.toLowerCase().endsWith('.pdf');
}

/**
 * Detect a PDF by its file header as a fallback for filenames whose extension
 * contains unexpected or browser-specific Unicode characters.
 */
async function hasPDFSignature(fileHandle) {
    try {
        const file = await fileHandle.getFile();
        return await blobHasPDFSignature(file);
    } catch (error) {
        console.warn(`Could not inspect file "${fileHandle.name}":`, error);
        return false;
    }
}

async function blobHasPDFSignature(file) {
    try {
        const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
        const pdfSignature = [0x25, 0x50, 0x44, 0x46, 0x2D]; // %PDF-

        return pdfSignature.every((byte, index) => header[index] === byte);
    } catch (error) {
        console.warn(`Could not inspect file "${file.name}":`, error);
        return false;
    }
}

/**
 * Generate ZIP file with renamed PDFs
 */
async function generateZipFile(pdfFiles) {
    const zip = new JSZip();
    
    for (const pdf of pdfFiles) {
        const file = pdf.file || await pdf.fileHandle.getFile();
        const arrayBuffer = await file.arrayBuffer();
        zip.file(pdf.sequentialName, arrayBuffer);
    }

    return await zip.generateAsync({ type: 'blob' });
}

/**
 * Generate mapping file content
 */
function generateMappingFile() {
    const mapping = {
        forward: pdfMapping.forward,
        reverse: pdfMapping.reverse,
        metadata: {
            totalFiles: Object.keys(pdfMapping.forward).length,
            generatedAt: new Date().toISOString(),
            description: 'Bidirectional mapping between sequential numbers and original subdirectory names'
        }
    };

    return new Blob([JSON.stringify(mapping, null, 2)], { type: 'application/json' });
}

/**
 * Update status message and progress bar
 */
function updateStatus(message, progress) {
    statusMessage.textContent = message;
    
    if (progress > 0) {
        progressBar.classList.remove('hidden');
        progressFill.style.width = `${progress}%`;
    }
}

/**
 * Show results section
 */
function showResults(pdfCount) {
    resultsSection.classList.remove('hidden');
    zipInfo.textContent = `${pdfCount} PDF files`;
    mappingInfo.textContent = `${pdfCount} mappings`;
}

/**
 * Download ZIP file
 */
function downloadZip() {
    if (!generatedZip) {
        showError('No ZIP file available. Please select a directory first.');
        return;
    }

    const blob = generatedZip;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pdfs.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Download mapping file
 */
function downloadMapping() {
    if (!generatedMapping) {
        showError('No mapping file available. Please select a directory first.');
        return;
    }

    const blob = generatedMapping;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mapping.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Show error message
 */
function showError(message) {
    errorSection.classList.remove('hidden');
    errorMessage.textContent = message;
}

/**
 * Reset UI to initial state
 */
function resetUI() {
    errorSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    progressBar.classList.add('hidden');
    progressFill.style.width = '0%';
    generatedZip = null;
    generatedMapping = null;
    pdfMapping = { forward: {}, reverse: {} };
}
