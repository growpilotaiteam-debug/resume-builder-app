import React, { useState, useCallback } from 'react';
import axios from 'axios';
import { UploadCloud, CheckCircle2, AlertCircle, FileText, Briefcase, Building, KeyRound, Loader2, Download } from 'lucide-react';
import { useDropzone } from 'react-dropzone';

const API_URL = 'http://localhost:5000';

function App() {
  const [resumeUploaded, setResumeUploaded] = useState(false);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [resumePreview, setResumePreview] = useState('');

  const [jd, setJd] = useState('');
  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');

  const [generateLoading, setGenerateLoading] = useState(false);
  const [generateError, setGenerateError] = useState('');
  const [tailoredPreview, setTailoredPreview] = useState('');

  const onDrop = useCallback(async (acceptedFiles) => {
    if (acceptedFiles.length === 0) return;
    const file = acceptedFiles[0];

    setUploadLoading(true);
    setUploadError('');

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const res = await axios.post(`${API_URL}/upload-resume`, formData);
      setResumeUploaded(true);
      setResumePreview(res.data.textPreview);
    } catch (err) {
      setUploadError(err.response?.data?.error || 'Failed to upload resume');
    } finally {
      setUploadLoading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']
    },
    maxFiles: 1,
    disabled: resumeUploaded || uploadLoading
  });

  const handleGenerate = async () => {
    setGenerateLoading(true);
    setGenerateError('');
    setTailoredPreview('');

    try {
      const res = await axios.post(`${API_URL}/generate`, { jd, company, title });
      setTailoredPreview(res.data.previewText);

      // Trigger download
      const downloadUrl = `${API_URL}${res.data.downloadUrl}`;
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', res.data.downloadUrl.split('/').pop());
      document.body.appendChild(link);
      link.click();
      link.remove();

    } catch (err) {
      setGenerateError(err.response?.data?.error || 'Failed to generate tailored resume');
    } finally {
      setGenerateLoading(false);
    }
  };

  const handleClear = () => {
    setJd('');
    setCompany('');
    setTitle('');
    setGenerateError('');
    setTailoredPreview('');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center py-10 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-10 text-center">
        <div className="inline-flex items-center justify-center space-x-3 bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-100">
          <FileText className="w-8 h-8 text-primary-600" />
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary-600 to-primary-400">
            AI Resume Tailor
          </h1>
        </div>
        <p className="mt-4 text-slate-500 max-w-xl mx-auto">
          Upload your base resume once, paste a job description, and perfectly tailor your resume for every application.
        </p>
      </header>

      <main className="w-full max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Left Column: Resume Upload */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-xl font-semibold text-slate-800 mb-4 flex items-center">
              <UploadCloud className="w-5 h-5 mr-2 text-primary-500" />
              Base Resume
            </h2>

            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200 ${resumeUploaded ? 'border-emerald-200 bg-emerald-50 cursor-default' :
                  isDragActive ? 'border-primary-400 bg-primary-50' :
                    'border-slate-300 hover:border-primary-400 hover:bg-slate-50 cursor-pointer'
                }`}
            >
              <input {...getInputProps()} />

              {uploadLoading ? (
                <div className="flex flex-col items-center text-slate-500">
                  <Loader2 className="w-10 h-10 animate-spin text-primary-500 mb-3" />
                  <p className="font-medium">Extracting text...</p>
                </div>
              ) : resumeUploaded ? (
                <div className="flex flex-col items-center text-emerald-600">
                  <CheckCircle2 className="w-12 h-12 mb-3" />
                  <p className="font-semibold text-lg">Resume Ready</p>
                  <p className="text-sm text-emerald-600/80 mt-1">Saved securely on your machine.</p>
                </div>
              ) : (
                <div className="flex flex-col items-center text-slate-500">
                  <UploadCloud className="w-10 h-10 mb-3 text-slate-400" />
                  <p className="font-medium text-slate-700">Drop PDF or DOCX here</p>
                  <p className="text-sm mt-1">or click to browse</p>
                </div>
              )}
            </div>

            {uploadError && (
              <div className="mt-4 flex items-center text-red-600 bg-red-50 p-3 rounded-lg text-sm">
                <AlertCircle className="w-4 h-4 mr-2 flex-shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            {resumePreview && !uploadLoading && (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Original Text Snippet</p>
                <div className="bg-slate-50 rounded-lg p-3 text-xs text-slate-600 font-mono leading-relaxed h-32 overflow-y-auto">
                  {resumePreview}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Job Details & Generator */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col h-full">
            <h2 className="text-xl font-semibold text-slate-800 mb-6 flex items-center leading-none">
              <Briefcase className="w-5 h-5 mr-2 text-primary-500" />
              Target Job Details
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="flex items-center text-sm font-medium text-slate-700 mb-1">
                  <Building className="w-4 h-4 mr-1.5 text-slate-400" /> Company Name <span className="text-slate-400 ml-1 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow outline-none"
                  placeholder="e.g. Acme Corp"
                />
              </div>
              <div>
                <label className="flex items-center text-sm font-medium text-slate-700 mb-1">
                  <KeyRound className="w-4 h-4 mr-1.5 text-slate-400" /> Job Title <span className="text-slate-400 ml-1 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow outline-none"
                  placeholder="e.g. Senior Frontend Engineer"
                />
              </div>
            </div>

            <div className="flex-1 flex flex-col mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Job Description <span className="text-red-500">*</span>
              </label>
              <textarea
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                className="w-full flex-1 min-h-[160px] px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow outline-none resize-none font-sans text-sm"
                placeholder="Paste the full job description here..."
              />
            </div>

            {generateError && (
              <div className="mb-6 flex items-start text-red-600 bg-red-50 p-4 rounded-xl text-sm border border-red-100">
                <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-red-800">Generation Blocked / Failed</p>
                  <p className="mt-1">{generateError}</p>
                </div>
              </div>
            )}

            <div className="flex gap-4">
              <button
                onClick={handleGenerate}
                disabled={!resumeUploaded || !jd || generateLoading}
                className="flex-1 bg-primary-600 hover:bg-primary-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-xl shadow-sm transition-all flex items-center justify-center"
              >
                {generateLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Tailoring Resume...
                  </>
                ) : (
                  'Generate Tailored Resume'
                )}
              </button>
              <button
                onClick={handleClear}
                disabled={generateLoading}
                className="px-6 py-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl transition-all"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Preview Area */}
      {tailoredPreview && (
        <section className="w-full max-w-6xl mt-8">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
            <div className="bg-slate-50 border-b border-slate-100 px-6 py-4 flex justify-between items-center">
              <h3 className="font-semibold text-slate-800 flex items-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 mr-2" />
                Tailored Resume Preview
              </h3>
              <p className="text-sm font-medium text-slate-500 flex items-center">
                <Download className="w-4 h-4 mr-1" />
                DOCX File Downloaded Automatically
              </p>
            </div>
            <div className="p-8 pb-12 overflow-x-auto bg-white">
              <pre className="text-sm text-slate-700 font-serif leading-relaxed whitespace-pre-wrap max-w-3xl mx-auto">
                {tailoredPreview}
              </pre>
            </div>
          </div>
        </section>
      )}

    </div>
  );
}

export default App;
