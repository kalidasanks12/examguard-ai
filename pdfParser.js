// pdfParser.js
// Utility to extract text from a PDF and parse student group allocations
// Requires pdf.js (loaded via CDN)

// Set worker path
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';

// Keywords to ignore (case-insensitive) to avoid identifying headers as data
const FORBIDDEN_KEYWORDS = [
  "student", "groups", "department", "dept", "name", "from", "to", 
  "classroom", "rooms", "room", "rows", "columns", "cols", "capacity", 
  "invigilator", "invigilators", "seating", "configuration", "bench", "roll"
];

// Standard departments for matching
const VALID_DEPTS = ["CSE", "ECE", "EEE", "MECH", "CIVIL", "IT", "AI&DS", "MBA", "MCA", "S&H", "ENGLISH", "MATHS", "PHYSICS", "CHEMISTRY", "PHARMACY", "NURSING", "BIO", "AGRI", "AERO"];

function isHeader(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  const words = t.split(/\s+/);
  return words.some(word => 
    FORBIDDEN_KEYWORDS.some(k => word === k || word.startsWith(k))
  );
}

window.extractStudentsFromPDF = async function(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      fullText += textContent.items.map(item => item.str).join(' ') + ' ';
    }

    console.log("Extracted PDF Text Length:", fullText.length);

    const matches = [];
    const deptAnchor = VALID_DEPTS.join('|');
    // Regex anchored to valid departments: (Dept) [space/sep] (From) [space/sep] (To)
    const anchoredRegex = new RegExp(`\\b(${deptAnchor})\\s*(\\d+)\\s*(?:to|-|\\s+)\\s*(\\d+)\\b`, 'gi');
    
    let match;
    while ((match = anchoredRegex.exec(fullText)) !== null) {
      let deptName = match[1].trim();
      let fromNum = parseInt(match[2], 10);
      let toNum = parseInt(match[3], 10);

      if (fromNum > 0 && toNum >= fromNum && (toNum - fromNum < 500)) {
        matches.push({ dept: deptName, from: fromNum, to: toNum });
      }
    }

    // Fallback for non-standard depts (3-6 uppercase letters)
    if (matches.length === 0) {
      const genericRegex = /\b([A-Z]{2,6})\s+(\d+)\s*(?:to|-|\s+)\s*(\d+)\b/gi;
      while ((match = genericRegex.exec(fullText)) !== null) {
        let deptName = match[1].trim();
        let fromNum = parseInt(match[2], 10);
        let toNum = parseInt(match[3], 10);
        if (!isHeader(deptName)) {
           matches.push({ dept: deptName, from: fromNum, to: toNum });
        }
      }
    }

    const uniqueGroups = [];
    const seen = new Set();
    matches.forEach(m => {
      const hash = `${m.dept.toLowerCase()}-${m.from}-${m.to}`;
      if (!seen.has(hash)) { seen.add(hash); uniqueGroups.push(m); }
    });

    // Extract Rooms/Classrooms
    const roomMatches = [];
    // Matches: Room Name, Rows, Columns
    const roomPattern = /\b([A-Za-z][0-9]{2,4})\s+(\d{1,2})\s+(\d{1,2})\b/gi;
    let rMatch;
    while ((rMatch = roomPattern.exec(fullText)) !== null) {
      const name = rMatch[1].trim();
      const rows = parseInt(rMatch[2], 10);
      const cols = parseInt(rMatch[3], 10);

      if (!isHeader(name) && rows > 0 && cols > 0 && rows < 25 && cols < 25) {
        roomMatches.push({ name, rows, cols, benches: rows * cols }); 
      }
    }

    // Fallback room search for standard labels
    if (roomMatches.length === 0) {
      const fallbackRegex = /\b(?:room|hall|lh|block)\s*#?([A-Za-z0-9-]+)([^\d]{1,40}?)(\d{1,3})\b/gi;
      while ((rMatch = fallbackRegex.exec(fullText)) !== null) {
        let roomName = rMatch[1].trim();
        let benches = parseInt(rMatch[3], 10);
        if (!isHeader(roomName) && benches > 0 && benches <= 200) {
          const side = Math.ceil(Math.sqrt(benches));
          roomMatches.push({ name: roomName, rows: side, cols: side, benches });
        }
      }
    }
    
    const uniqueRooms = [];
    const seenRooms = new Set();
    roomMatches.forEach(r => {
      const rHash = `${r.name.toLowerCase()}`;
      if (!seenRooms.has(rHash)) { seenRooms.add(rHash); uniqueRooms.push(r); }
    });

    return { groups: uniqueGroups, rooms: uniqueRooms };

  } catch (err) {
    console.error("PDF Parsing Error:", err);
    throw new Error("Failed to read the PDF document.");
  }
};

window.extractInvigilatorsFromPDF = async function(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      fullText += textContent.items.map(item => item.str).join(' ') + ' ';
    }

    const depts = ["CSE", "ECE", "EEE", "MECH", "CIVIL", "IT", "AI&DS", "MBA", "MCA", "S&H", "ENGLISH", "MATHS", "PHYSICS", "CHEMISTRY", "PHARMACY", "NURSING"];
    const deptRegexStr = depts.join('|');
    
    // Pattern: Name [Separated] Department
    const invigRegex = new RegExp(`(?:([A-Za-z.\\s]{3,30})\\s*(?:-|\\(|\\/|\\:|\\s)\\s*(${deptRegexStr}))|(?:(${deptRegexStr})\\s*(?:-|\\(|\\/|\\:|\\s)\\s*([A-Za-z.\\s]{3,30}))`, 'gi');
    
    const matches = [];
    let match;
    while ((match = invigRegex.exec(fullText)) !== null) {
      let name, dept;
      if (match[1]) {
        name = match[1].trim();
        dept = match[2];
      } else if (match[3]) {
        dept = match[3];
        name = match[4].trim();
      }
      
      if (name && !isHeader(name) && name.length > 2 && /[A-Za-z]/.test(name)) {
        matches.push({ name, dept });
      }
    }

    const uniqueInvigs = [];
    const seen = new Set();
    matches.forEach(m => {
      const hash = `${m.name.toLowerCase()}-${m.dept.toLowerCase()}`;
      if (!seen.has(hash)) { seen.add(hash); uniqueInvigs.push(m); }
    });

    return { invigilators: uniqueInvigs };

  } catch (err) {
    console.error("PDF Parsing Error:", err);
    throw new Error("Failed to read the PDF document.");
  }
};
