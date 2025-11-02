
import React, { useRef, useState } from 'react';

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
                // The result is a data URL, so we split to get only the base64 part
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
};
