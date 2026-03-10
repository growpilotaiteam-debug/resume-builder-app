const express = require('express');
const cors = require('cors');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require('docx');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Set up storage directories
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');
const outputDir = path.join(__dirname, 'output');

[dataDir, uploadsDir, outputDir].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use('/output', express.static(outputDir));

// Multer config for file upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname),
});
const upload = multer({ storage });

// File paths for persistence
const RESUME_JSON_PATH = path.join(dataDir, 'stored_resume.json');
const HISTORY_JSON_PATH = path.join(dataDir, 'stored_history.json');

// Helper to block restricted keywords
const BLOCKED_KEYWORDS = ['equity', 'security clearance', 'clearance', 'citizenship', 'unpaid', 'commission only'];
const isJobAllowed = (text) => {
  const lowerText = text.toLowerCase();
  for (const keyword of BLOCKED_KEYWORDS) {
    if (lowerText.includes(keyword)) return false;
  }
  return true;
};

// 1. Upload Resume Endpoint
app.post('/upload-resume', upload.single('resume'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  try {
    const filePath = req.file.path;
    let extractedText = '';

    if (req.file.mimetype === 'application/pdf') {
      const dataBuffer = fs.readFileSync(filePath);
      const data = await pdfParse(dataBuffer);
      extractedText = data.text;
    } else if (
      req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      req.file.originalname.endsWith('.docx')
    ) {
      const result = await mammoth.extractRawText({ path: filePath });
      extractedText = result.value;
    } else {
      return res.status(400).json({ error: 'Unsupported file type. Use PDF or DOCX.' });
    }

    fs.writeFileSync(RESUME_JSON_PATH, JSON.stringify({ text: extractedText }), 'utf8');

    // Clean up uploaded file
    fs.unlinkSync(filePath);

    res.json({ message: 'Resume uploaded and extracted successfully', textPreview: extractedText.substring(0, 200) + '...' });
  } catch (error) {
    console.error('Extraction error:', error);
    res.status(500).json({ error: 'Failed to extract text from resume' });
  }
});

// 2. Generate Tailored Resume Endpoint
app.post('/generate', async (req, res) => {
  const { jd, company, title } = req.body;

  if (!jd) return res.status(400).json({ error: 'Job description is required' });

  // Check for blocked keywords
  if (!isJobAllowed(jd)) {
    return res.status(403).json({ error: 'This job is restricted – generation blocked (contains blocked keywords like equity, unpaid, clearance)' });
  }

  // Load stored resume
  if (!fs.existsSync(RESUME_JSON_PATH)) {
    return res.status(400).json({ error: 'No stored resume found. Please upload one first.' });
  }
  const storedResumeData = JSON.parse(fs.readFileSync(RESUME_JSON_PATH, 'utf8'));
  const originalResume = storedResumeData.text;

  // Init Gemini
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'API key not configured in backend' });
  }
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const systemInstruction = `You are an expert ATS resume optimizer and career coach.
Your goal is to rewrite the provided resume so it perfectly aligns with the provided Job Description, maximizing the ATS match rate.
Strict rules for rewriting:
1. TRUTHFULNESS: NEVER invent background, companies, roles, degrees, or dates.
2. SKILLS: Actively compare the Job Description skills with the resume. You MUST rewrite the Skills section to prominently feature keywords and technologies from the JD that the candidate actually possesses or can reasonably claim based on their experience. Remove irrelevant skills.
3. EXPERIENCE: You MUST rewrite the bullet points under the work experience. Use strong action verbs. Integrate keywords from the job description naturally into these bullet points. Quantify achievements where possible. Reframe their existing experience to sound exactly like what the employer is asking for.
4. SUMMARY: If a summary exists, rewrite it completely to position the candidate exactly as the ideal person for this specific job description.
5. FORMAT: Output ONLY the full tailored resume as clean, professional plain text (use markdown-like formatting for sections/headings/bullets). DO NOT wrap in markdown code blocks. Provide NO introductory or concluding conversational text.`;

  const userPrompt = `System instructions: ${systemInstruction}

Job description to target:
${jd}

Original resume text to rewrite:
${originalResume}

Rewrite the resume strictly following the rules. Make sure the output is substantially different and highly tailored to the target job. Output ONLY the resume text.`;

  try {
    const result = await model.generateContent(userPrompt);
    const tailoredText = result.response.text();

    // Generate DOCX
    const doc = createDocxFromMarkdown(tailoredText);
    const sanitizedCompany = (company || 'Company').replace(/[^a-z0-9]/gi, '_');
    const sanitizedTitle = (title || 'Role').replace(/[^a-z0-9]/gi, '_');
    const dateStr = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const fileName = `Tailored_Resume_${sanitizedCompany}_${sanitizedTitle}_${dateStr}.docx`;
    const outputPath = path.join(outputDir, fileName);

    const buffer = await Packer.toBuffer(doc);
    fs.writeFileSync(outputPath, buffer);

    // Save to history
    saveToHistory({
      timestamp: new Date().toISOString(),
      company,
      title,
      jdSnippet: jd.substring(0, 100) + '...',
      fileName
    });

    res.json({
      previewText: tailoredText,
      downloadUrl: `/output/${fileName}`
    });
  } catch (error) {
    console.error('Gemini API Error:', error);
    res.status(500).json({ error: 'Error generating tailored resume. ' + error.message });
  }
});

// History endpoint
app.get('/history', (req, res) => {
  if (!fs.existsSync(HISTORY_JSON_PATH)) return res.json([]);
  const history = JSON.parse(fs.readFileSync(HISTORY_JSON_PATH, 'utf8'));
  res.json(history);
});

// Helper functions for Word Doc and History
function saveToHistory(entry) {
  let history = [];
  if (fs.existsSync(HISTORY_JSON_PATH)) {
    history = JSON.parse(fs.readFileSync(HISTORY_JSON_PATH, 'utf8'));
  }
  history.unshift(entry); // add to top
  // keep last 50
  if (history.length > 50) history = history.slice(0, 50);
  fs.writeFileSync(HISTORY_JSON_PATH, JSON.stringify(history, null, 2), 'utf8');
}

// Very basic markdown to DOCX converter
function createDocxFromMarkdown(text) {
  const lines = text.split('\n');
  const children = [];

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    if (line.startsWith('# ')) {
      children.push(new Paragraph({ text: line.replace('# ', ''), heading: HeadingLevel.HEADING_1 }));
    } else if (line.startsWith('## ')) {
      children.push(new Paragraph({ text: line.replace('## ', ''), heading: HeadingLevel.HEADING_2 }));
    } else if (line.startsWith('### ')) {
      children.push(new Paragraph({ text: line.replace('### ', ''), heading: HeadingLevel.HEADING_3 }));
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      children.push(new Paragraph({ text: line.substring(2), bullet: { level: 0 } }));
    } else {
      children.push(new Paragraph({ text: line }));
    }
  }

  return new Document({
    sections: [{
      properties: {},
      children: children,
    }]
  });
}

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
