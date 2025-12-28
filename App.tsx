
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Topic, Message, AppState } from './types';
import { TOPICS } from './constants';
import { getChatResponse, generateSpeech, transcribeAudio, decode, decodeAudioData } from './services/geminiService';

const App: React.FC = () => {
  const [currentTopic, setCurrentTopic] = useState<Topic>(Topic.EDUCATION);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'স্বাগতম! আমি আপনাকে শিক্ষা বিষয়ে সাহায্য করতে পারি। আপনি আপনার প্রশ্নটি নিচে লিখতে পারেন।',
      timestamp: Date.now()
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleTopicChange = (topic: Topic) => {
    setCurrentTopic(topic);
    setMessages([
      {
        id: Date.now().toString(),
        role: 'assistant',
        content: `আপনি এখন ${topic} বিভাগ নির্বাচন করেছেন। এই বিষয়ে আপনার কোনো প্রশ্ন আছে?`,
        timestamp: Date.now()
      }
    ]);
  };

  const handleSend = async (text: string = input) => {
    if (!text.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    const { text: responseText, thought } = await getChatResponse(text, currentTopic, messages);
    
    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: responseText,
      timestamp: Date.now(),
      thought
    };

    setMessages(prev => [...prev, assistantMessage]);
    setIsLoading(false);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64 = (reader.result as string).split(',')[1];
          setIsLoading(true);
          const transcription = await transcribeAudio(base64);
          if (transcription) {
            handleSend(transcription);
          }
          setIsLoading(false);
        };
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Mic access denied", err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const playAudio = async (text: string) => {
    const audioDataUri = await generateSpeech(text);
    if (!audioDataUri) return;

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    const ctx = audioContextRef.current;
    
    const base64 = audioDataUri.split(',')[1];
    const bytes = decode(base64);
    const audioBuffer = await decodeAudioData(bytes, ctx, 24000, 1);
    
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start(0);
  };

  return (
    <div className="flex flex-col md:flex-row h-screen overflow-hidden text-gray-800">
      {/* Sidebar - Topic Selector */}
      <aside className="w-full md:w-64 bg-indigo-900 text-white flex flex-col p-6 shadow-xl z-10">
        <h1 className="text-2xl font-bold mb-8 flex items-center gap-2">
          <span className="text-yellow-400">🇧🇩</span> এআই সহায়ক
        </h1>
        <nav className="flex flex-col gap-2 flex-grow">
          <p className="text-xs uppercase tracking-wider text-indigo-300 font-semibold mb-2">বিভাগ নির্বাচন করুন</p>
          {TOPICS.map(topic => (
            <button
              key={topic}
              onClick={() => handleTopicChange(topic)}
              className={`text-left px-4 py-3 rounded-xl transition-all ${
                currentTopic === topic 
                ? 'bg-indigo-700 text-white shadow-inner font-bold border-l-4 border-yellow-400' 
                : 'hover:bg-indigo-800 text-indigo-200'
              }`}
            >
              {topic}
            </button>
          ))}
        </nav>
        <div className="mt-auto pt-6 border-t border-indigo-800">
          <p className="text-xs text-indigo-400">ভার্সন ১.০.০</p>
          <p className="text-xs text-indigo-400">Gemini 3 Pro দ্বারা চালিত</p>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-grow flex flex-col relative bg-gray-50">
        {/* Header */}
        <header className="bg-white border-b p-4 flex items-center justify-between shadow-sm sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-full text-indigo-600">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
            </div>
            <div>
              <h2 className="font-bold text-lg">{currentTopic} চ্যাটবট</h2>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                <p className="text-xs text-green-600 font-medium">অনলাইন</p>
              </div>
            </div>
          </div>
        </header>

        {/* Message Container */}
        <div className="flex-grow overflow-y-auto p-4 md:p-8 space-y-6">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] md:max-w-[70%] rounded-2xl p-4 shadow-sm ${
                msg.role === 'user' 
                ? 'bg-indigo-600 text-white rounded-tr-none' 
                : 'bg-white border border-gray-100 rounded-tl-none'
              }`}>
                {msg.thought && (
                   <details className="mb-2 text-xs opacity-60">
                     <summary className="cursor-pointer hover:underline">চিন্তা প্রক্রিয়া দেখুন</summary>
                     <div className="mt-1 italic p-2 bg-black/5 rounded">{msg.thought}</div>
                   </details>
                )}
                <p className="text-sm md:text-base leading-relaxed">{msg.content}</p>
                <div className={`mt-2 flex items-center gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <span className="text-[10px] opacity-60">
                    {new Date(msg.timestamp).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {msg.role === 'assistant' && (
                    <button 
                      onClick={() => playAudio(msg.content)}
                      className="p-1.5 hover:bg-indigo-50 rounded-full text-indigo-500 transition-colors"
                      title="শুনুন"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-white border p-4 rounded-2xl flex gap-1 items-center shadow-sm">
                <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input Bar */}
        <footer className="p-4 bg-white border-t">
          <div className="max-w-4xl mx-auto flex items-center gap-2">
            <div className="relative flex-grow">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="আপনার প্রশ্নটি এখানে লিখুন..."
                className="w-full bg-gray-100 border-none rounded-full py-3 px-6 pr-12 focus:ring-2 focus:ring-indigo-500 transition-all text-sm md:text-base outline-none"
              />
              <button 
                onMouseDown={startRecording}
                onMouseUp={stopRecording}
                onMouseLeave={stopRecording}
                className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full transition-all ${
                  isRecording ? 'bg-red-500 text-white scale-110 animate-pulse' : 'bg-transparent text-gray-500 hover:text-indigo-600'
                }`}
                title="ভয়েস ইনপুট"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
            <button
              onClick={() => handleSend()}
              disabled={isLoading || !input.trim()}
              className="bg-indigo-600 text-white p-3 rounded-full hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 transform rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
          <p className="text-[10px] text-center text-gray-400 mt-2">
            ভয়েস ইনপুট করতে আইকনে টিপে ধরে রাখুন। এই অ্যাপটি জেমিনি এআই ব্যবহার করে।
          </p>
        </footer>
      </main>
    </div>
  );
};

export default App;
