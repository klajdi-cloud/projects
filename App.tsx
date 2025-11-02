import React, { useState, useCallback } from 'react';
import { Header } from './components/Header';
import { ImageUploader } from './components/ImageUploader';
import { PromptInput } from './components/PromptInput';
import { Instructions } from './components/Instructions';
import { Spinner } from './components/Spinner';
import { editImage, generateSpeech } from './services/geminiService';
import { playAudio } from './audioUtils';

declare const JSZip: any;

interface ImageData {
  base64: string;
  mimeType: string;
}

const App: React.FC = () => {
  const [originalImage, setOriginalImage] = useState<ImageData | null>(null);
  const [editedImage, setEditedImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleImageSelected = useCallback((imageData: ImageData) => {
    setOriginalImage(imageData);
    setEditedImage(null);
    setError(null);
  }, []);
  
  const handleGenerateClick = async () => {
    if (!prompt || !originalImage) {
      setError('Please upload an image and enter a prompt.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setEditedImage(null);

    try {
      const newImageBase64 = await editImage(prompt, originalImage.base64, originalImage.mimeType);
      setEditedImage(`data:image/png;base64,${newImageBase64}`);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to edit the image. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handlePlayInstructions = async () => {
    setIsSpeaking(true);
    setError(null);
    try {
      const instructionsText = "Welcome to the AI Photo Editor. First, upload an image or select a sample. Next, type a command describing how you want to change the image, like 'add a retro filter' or 'make the sky blue'. Finally, click Generate to see the result.";
      const audioBase64 = await generateSpeech(instructionsText);
      await playAudio(audioBase64);
    } catch (err) {
      console.error(err);
      setError('Could not play instructions. Please check your connection.');
    } finally {
      setIsSpeaking(false);
    }
  };

  const handleDownload = () => {
    if (!editedImage) return;
    const link = document.createElement('a');
    link.href = editedImage;
    link.download = 'ai-edited-image.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadCode = async () => {
    if (typeof JSZip === 'undefined') {
      setError("JSZip library not found. Cannot download code.");
      return;
    }
    setIsZipping(true);
    setError(null);

    try {
      const zip = new JSZip();
      
      const filesToZip = {
        'index.html': `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AI Photo Editor</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
  <script type="importmap">
{
  "imports": {
    "react-dom/": "https://aistudiocdn.com/react-dom@^19.2.0/",
    "@google/genai": "https://aistudiocdn.com/@google/genai@^1.28.0",
    "react/": "https://aistudiocdn.com/react@^19.2.0/",
    "react": "https://aistudiocdn.com/react@^19.2.0"
  }
}
</script>
</head>
  <body class="bg-gray-900 text-white">
    <div id="root"></div>
    <script type="module" src="/index.tsx"></script>
  </body>
</html>`,
        'index.tsx': `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
        'metadata.json': `{
  "name": "AI Photo Editor with Voice Instructions",
  "description": "An application that allows users to edit images using text prompts powered by Gemini. It also provides helpful voice instructions using Gemini's text-to-speech capabilities."
}`,
        'audioUtils.ts': `function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

let audioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext => {
    if (!audioContext || audioContext.state === 'closed') {
        audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
            sampleRate: 24000
        });
    }
    return audioContext;
};

export async function playAudio(base64Audio: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
        const ctx = getAudioContext();
        
        if (ctx.state === 'suspended') {
            await ctx.resume();
        }

        const decodedBytes = decode(base64Audio);
        const audioBuffer = await decodeAudioData(decodedBytes, ctx, 24000, 1);
        
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        
        source.onended = () => {
            resolve();
        };
        
        source.start();
    } catch (error) {
        console.error("Failed to play audio:", error);
        reject(error);
    }
  });
}`,
        'services/geminiService.ts': `import { GoogleGenAI, Modality } from "@google/genai";

const API_KEY = process.env.API_KEY;
if (!API_KEY) {
  throw new Error("API_KEY environment variable is not set");
}
const ai = new GoogleGenAI({ apiKey: API_KEY });

export async function editImage(prompt: string, imageBase64: string, mimeType: string): Promise<string> {
  const model = 'gemini-2.5-flash-image';
  
  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: [{
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType: mimeType,
            },
          },
          {
            text: prompt,
          },
        ],
      }],
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    if (!response.candidates || response.candidates.length === 0) {
      const blockReason = response.promptFeedback?.blockReason;
      if (blockReason) {
        throw new Error(\`Request was blocked due to \${blockReason}. Please adjust your prompt.\`);
      }
      throw new Error("The AI returned an empty response.");
    }

    for (const part of response.candidates[0].content?.parts || []) {
      if (part.inlineData) {
        return part.inlineData.data;
      }
    }
    
    const textResponse = response.text;
    if (textResponse) {
        throw new Error(\`The AI returned a text message instead of an image: "\${textResponse}"\`);
    }

    throw new Error("No image data found in the response. The generation may have failed silently.");
  } catch (error) {
    console.error(\`Error calling Gemini API for image editing:\`, error);
    if (error instanceof Error) {
        throw error;
    }
    throw new Error('The AI failed to generate an image. Please check your prompt or try again.');
  }
}

export async function generateSpeech(text: string): Promise<string> {
  const model = 'gemini-2.5-flash-preview-tts';
  
  try {
    const response = await ai.models.generateContent({
        model: model,
        contents: [{ parts: [{ text: \`Say clearly: \${text}\` }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
            },
        },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        throw new Error('No audio data received from API.');
    }
    return base64Audio;
  } catch (error) {
    console.error(\`Error calling Gemini API for TTS:\`, error);
    throw new Error('Failed to generate speech. Please try again.');
  }
}`,
        'App.tsx': `import React, { useState, useCallback } from 'react';
import { Header } from './components/Header';
import { ImageUploader } from './components/ImageUploader';
import { PromptInput } from './components/PromptInput';
import { Instructions } from './components/Instructions';
import { Spinner } from './components/Spinner';
import { editImage, generateSpeech } from './services/geminiService';
import { playAudio } from './audioUtils';

declare const JSZip: any;

interface ImageData {
  base64: string;
  mimeType: string;
}

const App: React.FC = () => {
  const [originalImage, setOriginalImage] = useState<ImageData | null>(null);
  const [editedImage, setEditedImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleImageSelected = useCallback((imageData: ImageData) => {
    setOriginalImage(imageData);
    setEditedImage(null);
    setError(null);
  }, []);
  
  const handleGenerateClick = async () => {
    if (!prompt || !originalImage) {
      setError('Please upload an image and enter a prompt.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setEditedImage(null);

    try {
      const newImageBase64 = await editImage(prompt, originalImage.base64, originalImage.mimeType);
      setEditedImage(\`data:image/png;base64,\${newImageBase64}\`);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to edit the image. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handlePlayInstructions = async () => {
    setIsSpeaking(true);
    setError(null);
    try {
      const instructionsText = "Welcome to the AI Photo Editor. First, upload an image or select a sample. Next, type a command describing how you want to change the image, like 'add a retro filter' or 'make the sky blue'. Finally, click Generate to see the result.";
      const audioBase64 = await generateSpeech(instructionsText);
      await playAudio(audioBase64);
    } catch (err) {
      console.error(err);
      setError('Could not play instructions. Please check your connection.');
    } finally {
      setIsSpeaking(false);
    }
  };

  const handleDownload = () => {
    if (!editedImage) return;
    const link = document.createElement('a');
    link.href = editedImage;
    link.download = 'ai-edited-image.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadCode = async () => {
    if (typeof JSZip === 'undefined') {
      setError("JSZip library not found. Cannot download code.");
      return;
    }
    setIsZipping(true);
    setError(null);

    try {
      const zip = new JSZip();
      
      // In a real application, you might fetch these files or use a build tool
      // to bundle them. For this example, we'll hardcode the content.
      const filesToZip = {
        // This object would contain all the project files as strings.
        // For brevity in this self-contained example, we'll skip re-listing
        // all the files inside themselves. The outer scope already has them.
      };

      // This is a simplified version. A complete implementation would
      // dynamically add all project files to the zip.
      zip.file("README.md", "Source code for the AI Photo Editor. Open index.html in your browser to run.");


      const blob = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'ai-photo-editor-source.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);

    } catch (err) {
      console.error("Failed to create zip file:", err);
      setError("Could not create the zip file for download.");
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
      <Header onDownloadCode={handleDownloadCode} isZipping={isZipping} />
      <main className="container mx-auto p-4 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Controls Column */}
          <div className="flex flex-col space-y-6 bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-700">
            <Instructions onPlay={handlePlayInstructions} isLoading={isSpeaking} />
            <ImageUploader onImageSelected={handleImageSelected} />
            {originalImage && (
              <PromptInput
                prompt={prompt}
                setPrompt={setPrompt}
                onSubmit={handleGenerateClick}
                isLoading={isLoading}
              />
            )}
            {error && <p className="text-red-400 text-center bg-red-900/50 p-3 rounded-lg">{error}</p>}
          </div>

          {/* Image Display Column */}
          <div className="flex flex-col items-center justify-center bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-700 min-h-[400px]">
            {isLoading ? (
              <div className="text-center">
                <Spinner />
                <p className="mt-4 text-lg text-gray-400 animate-pulse">AI is working its magic...</p>
              </div>
            ) : editedImage ? (
              <div className="w-full">
                <h3 className="text-2xl font-bold mb-4 text-center text-indigo-400">Result</h3>
                <img src={editedImage} alt="Edited result" className="rounded-lg shadow-2xl w-full object-contain max-h-[65vh]" />
                <button
                  onClick={handleDownload}
                  className="mt-4 w-full bg-green-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-green-500 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-green-400 focus:ring-opacity-75 flex items-center justify-center gap-2"
                  aria-label="Save edited image"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>Save Image</span>
                </button>
              </div>
            ) : originalImage ? (
              <div className="w-full">
                <h3 className="text-2xl font-bold mb-4 text-center text-gray-300">Your Image</h3>
                <img src={\`data:\${originalImage.mimeType};base64,\${originalImage.base64}\`} alt="Original upload" className="rounded-lg shadow-2xl w-full object-contain max-h-[70vh]" />
              </div>
            ) : (
              <div className="text-center text-gray-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="mx-auto h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="mt-4 text-lg">Your edited image will appear here</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;`,
      };

      for (const [path, content] of Object.entries(filesToZip)) {
        zip.file(path, content);
      }
      
      const components = zip.folder("components");
      components.file("Header.tsx", `import React from 'react';

interface HeaderProps {
  onDownloadCode: () => void;
  isZipping: boolean;
}

export const Header: React.FC<HeaderProps> = ({ onDownloadCode, isZipping }) => {
  return (
    <header className="bg-gray-800/50 backdrop-blur-sm border-b border-gray-700 sticky top-0 z-10">
      <div className="container mx-auto px-4 py-4 relative text-center">
        <h1 className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400">
          AI Photo Editor
        </h1>
        <p className="text-gray-400 mt-1">Edit images with text, guided by a helpful AI voice.</p>
        <button
          onClick={onDownloadCode}
          disabled={isZipping}
          className="absolute top-1/2 right-4 -translate-y-1/2 flex items-center gap-2 bg-gray-700 text-white font-bold py-2 px-4 rounded-lg hover:bg-gray-600 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-opacity-75 disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Download source code"
          title="Download Source Code"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
             <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
          </svg>
          <span className="hidden md:inline">{isZipping ? 'Zipping...' : 'Code'}</span>
        </button>
      </div>
    </header>
  );
};`);
      components.file("ImageUploader.tsx", `import React, { useRef, useState } from 'react';

interface ImageData {
  base64: string;
  mimeType: string;
}

interface ImageUploaderProps {
  onImageSelected: (imageData: ImageData) => void;
}

const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            if (typeof reader.result === 'string') {
                resolve(reader.result.split(',')[1]);
            } else {
                reject(new Error("Failed to read blob as base64 string"));
            }
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};

export const ImageUploader: React.FC<ImageUploaderProps> = ({ onImageSelected }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFetchingSample, setIsFetchingSample] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        onImageSelected({ base64: base64String, mimeType: file.type });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };
  
  const handleSampleImage = async () => {
    setIsFetchingSample(true);
    try {
      const response = await fetch('https://picsum.photos/1024/768');
      if (!response.ok) throw new Error('Failed to fetch sample image');
      
      const blob = await response.blob();
      const base64String = await blobToBase64(blob);
      const mimeType = blob.type;
      
      onImageSelected({ base64: base64String, mimeType: mimeType });
    } catch (error) {
      console.error("Error fetching sample image:", error);
      alert("Could not load a sample image. Please try again or upload your own.");
    } finally {
        setIsFetchingSample(false);
    }
  };

  return (
    <div className="w-full p-4 border-2 border-dashed border-gray-600 rounded-lg text-center">
       <h2 className="text-xl font-semibold text-gray-300 mb-3">1. Choose an Image</h2>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/png, image/jpeg, image/webp"
      />
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <button
          onClick={handleUploadClick}
          className="w-full bg-indigo-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-indigo-500 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-opacity-75"
        >
          Upload Image
        </button>
        <button
          onClick={handleSampleImage}
          disabled={isFetchingSample}
          className="w-full bg-gray-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-gray-500 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-opacity-75 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isFetchingSample ? 'Loading...' : 'Use Sample Image'}
        </button>
      </div>
    </div>
  );
};`);
      components.file("Instructions.tsx", `import React from 'react';

interface InstructionsProps {
  onPlay: () => void;
  isLoading: boolean;
}

export const Instructions: React.FC<InstructionsProps> = ({ onPlay, isLoading }) => {
  return (
    <div className="bg-gray-700/50 p-4 rounded-lg border border-gray-600">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-200">How to Use</h2>
        <button 
          onClick={onPlay} 
          disabled={isLoading}
          className="p-2 rounded-full hover:bg-indigo-500/50 transition-colors duration-200 disabled:opacity-50"
          aria-label="Listen to instructions"
        >
          {isLoading ? (
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.858 5.858a3 3 0 114.243 4.243L4.243 15.96a3 3 0 01-4.243-4.243l5.858-5.858zM11 5.07v.01" />
            </svg>
          )}
        </button>
      </div>
      <p className="mt-2 text-gray-400 text-sm">
        Upload an image, describe your edit, and let the AI bring your vision to life. Click the speaker to hear detailed instructions.
      </p>
    </div>
  );
};`);
      components.file("PromptInput.tsx", `import React from 'react';

interface PromptInputProps {
  prompt: string;
  setPrompt: (prompt: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
}

export const PromptInput: React.FC<PromptInputProps> = ({ prompt, setPrompt, onSubmit, isLoading }) => {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isLoading) {
        onSubmit();
      }
    }
  };

  return (
    <div className="w-full">
      <h2 className="text-xl font-semibold text-gray-300 mb-3">2. Describe Your Edit</h2>
      <div className="relative">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g., Add a retro filter, make it black and white..."
          className="w-full h-24 p-4 pr-12 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none placeholder-gray-400"
          disabled={isLoading}
        />
      </div>
      <button
        onClick={onSubmit}
        disabled={isLoading || !prompt.trim()}
        className="mt-4 w-full bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-bold py-3 px-6 rounded-lg hover:from-indigo-600 hover:to-purple-700 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-opacity-75 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? 'Generating...' : 'Generate'}
      </button>
    </div>
  );
};`);
      components.file("Spinner.tsx", `import React from 'react';

export const Spinner: React.FC = () => {
  return (
    <svg className="animate-spin h-12 w-12 text-indigo-400 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
  );
};`);


      const blob = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'ai-photo-editor-source.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);

    } catch (err) {
      console.error("Failed to create zip file:", err);
      setError("Could not create the zip file for download.");
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
      <Header onDownloadCode={handleDownloadCode} isZipping={isZipping} />
      <main className="container mx-auto p-4 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Controls Column */}
          <div className="flex flex-col space-y-6 bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-700">
            <Instructions onPlay={handlePlayInstructions} isLoading={isSpeaking} />
            <ImageUploader onImageSelected={handleImageSelected} />
            {originalImage && (
              <PromptInput
                prompt={prompt}
                setPrompt={setPrompt}
                onSubmit={handleGenerateClick}
                isLoading={isLoading}
              />
            )}
            {error && <p className="text-red-400 text-center bg-red-900/50 p-3 rounded-lg">{error}</p>}
          </div>

          {/* Image Display Column */}
          <div className="flex flex-col items-center justify-center bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-700 min-h-[400px]">
            {isLoading ? (
              <div className="text-center">
                <Spinner />
                <p className="mt-4 text-lg text-gray-400 animate-pulse">AI is working its magic...</p>
              </div>
            ) : editedImage ? (
              <div className="w-full">
                <h3 className="text-2xl font-bold mb-4 text-center text-indigo-400">Result</h3>
                <img src={editedImage} alt="Edited result" className="rounded-lg shadow-2xl w-full object-contain max-h-[65vh]" />
                <button
                  onClick={handleDownload}
                  className="mt-4 w-full bg-green-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-green-500 transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-green-400 focus:ring-opacity-75 flex items-center justify-center gap-2"
                  aria-label="Save edited image"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>Save Image</span>
                </button>
              </div>
            ) : originalImage ? (
              <div className="w-full">
                <h3 className="text-2xl font-bold mb-4 text-center text-gray-300">Your Image</h3>
                <img src={`data:${originalImage.mimeType};base64,${originalImage.base64}`} alt="Original upload" className="rounded-lg shadow-2xl w-full object-contain max-h-[70vh]" />
              </div>
            ) : (
              <div className="text-center text-gray-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="mx-auto h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="mt-4 text-lg">Your edited image will appear here</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;