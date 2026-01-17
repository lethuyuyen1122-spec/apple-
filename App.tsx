import React, { useState } from 'react';
import { ChatInterface } from './components/ChatInterface';
import { LiveSession } from './components/LiveSession';

function App() {
  const [isLiveMode, setIsLiveMode] = useState(false);

  return (
    <div className="h-full bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 flex items-center justify-center">
      {/* Main Chat Interface */}
      <div className="w-full h-full md:h-[90vh] md:w-[95vw] max-w-5xl">
        <ChatInterface onStartLive={() => setIsLiveMode(true)} />
      </div>

      {/* Live Audio Overlay */}
      {isLiveMode && (
        <LiveSession onEndSession={() => setIsLiveMode(false)} />
      )}
    </div>
  );
}

export default App;
