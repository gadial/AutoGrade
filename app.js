// Global variables to store generated files
let generatedZip = null;
let generatedMapping = null;
let pdfMapping = {}; // Stores the mapping between original names and sequential numbers

// DOM Elements
const selectDirBtn = document.getElementById('selectDirBtn');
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
downloadZipBtn.addEventListener('click', downloadZip);
downloadMappingBtn.addEventListener('click', downloadMapping);

/**
 * Handle directory selection
 */
async function handleDirectorySelect() {
    try {
        // Check if File System Access API is supported
        if (!('showDirectoryPicker' in window)) {
            throw new Error('Your browser does not support the File System Access API. Please use Chrome or Edge.');
        }

        // Reset previous results
        resetUI();
        
        // Show status section
        statusSection.classList.remove('hidden');
        updateStatus('Opening directory picker...', 0);

        // Open directory picker
        const dirHandle = await window.showDirectoryPicker();
        
        updateStatus(`Selected: ${dirHandle.name}`, 10);
        selectedDirEl.textContent = `Selected: ${dirHandle.name}`;

        // Process the directory
        await processDirectory(dirHandle);

    } catch (error) {
        console.error('Error:', error);
        showError(error.message || 'An error occurred while selecting the directory');
    }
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
        if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.pdf')) {
            return entry;
        }
    }
    return null;
}

/**
 * Generate ZIP file with renamed PDFs
 */
async function generateZipFile(pdfFiles) {
    const zip = new JSZip();
    
    for (const pdf of pdfFiles) {
        const file = await pdf.fileHandle.getFile();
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