
import React from 'react';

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
};
