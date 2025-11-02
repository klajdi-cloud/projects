import React from 'react';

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
};
