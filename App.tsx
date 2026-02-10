
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameStatus, MathProblem, RankingEntry, OperationCategory, GameResult } from './types';
import { generateProblem } from './utils/mathUtils';
import { getAIReview } from './services/geminiService';

const DEFAULT_DURATION = 60;

const CircularTimer: React.FC<{ timeLeft: number; total: number }> = ({ timeLeft, total }) => {
  const radius = 65;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (timeLeft / total) * circumference;
  const isUrgent = timeLeft < 10;

  return (
    <div className="relative flex items-center justify-center w-36 h-36 md:w-40 md:h-40">
      <svg className="transform -rotate-90 w-full h-full">
        <circle cx="50%" cy="50%" r={radius} stroke="currentColor" strokeWidth="12" fill="transparent" className="text-slate-100" />
        <circle 
          cx="50%" cy="50%" r={radius} stroke="currentColor" strokeWidth="12" fill="transparent" 
          strokeDasharray={circumference} 
          style={{ strokeDashoffset: offset, transition: 'stroke-dashoffset 0.5s linear' }} 
          className={isUrgent ? 'text-rufinoRed' : 'text-rufinoBlue'} 
          strokeLinecap="round" 
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className={`text-4xl md:text-5xl font-black ${isUrgent ? 'text-rufinoRed animate-pulse' : 'text-rufinoBlue'}`}>
          {Math.max(0, timeLeft)}
        </span>
        <span className="text-[7px] font-bold uppercase tracking-widest text-slate-400">Segundos</span>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const [status, setStatus] = useState<GameStatus>('IDLE');
  const [playerName, setPlayerName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<OperationCategory>('GENERAL');
  const [initialTime, setInitialTime] = useState(DEFAULT_DURATION);
  const [countdown, setCountdown] = useState(3);
  const [timeLeft, setTimeLeft] = useState(DEFAULT_DURATION);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [solvedCount, setSolvedCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [currentProblem, setCurrentProblem] = useState<MathProblem | null>(null);
  const [userInput, setUserInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'incorrect'; value: number } | null>(null);
  const [ranking, setRanking] = useState<RankingEntry[]>([]);
  const [gameHistory, setGameHistory] = useState<any[]>([]);
  const [aiReview, setAiReview] = useState<any>(null);
  const [isLoadingReview, setIsLoadingReview] = useState(false);

  const timerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedRanking = localStorage.getItem('rufino_ranking');
    if (savedRanking) {
      try {
        setRanking(JSON.parse(savedRanking));
      } catch (e) {
        setRanking([]);
      }
    }
  }, []);

  const startNewProblem = useCallback(() => {
    const newLevel = Math.floor(solvedCount / 5) + 1;
    setLevel(newLevel);
    setCurrentProblem(generateProblem(newLevel, solvedCount, selectedCategory));
    setUserInput('');
  }, [solvedCount, selectedCategory]);

  const startGame = () => {
    if (!playerName.trim()) return;
    setStatus('COUNTDOWN');
    setCountdown(3);
    setScore(0);
    setLevel(1);
    setSolvedCount(0);
    setCorrectCount(0);
    setIncorrectCount(0);
    setGameHistory([]);
    setAiReview(null);
    setTimeLeft(initialTime);
    setFeedback(null);
  };

  useEffect(() => {
    if (status === 'COUNTDOWN') {
      const interval = window.setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            clearInterval(interval);
            setStatus('PLAYING');
            startNewProblem();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [status, startNewProblem]);

  useEffect(() => {
    if (status === 'PLAYING') {
      timerRef.current = window.setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            handleGameOver();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }
  }, [status]);

  useEffect(() => {
    if (status === 'PLAYING' && inputRef.current && !feedback) {
      inputRef.current.focus();
    }
  }, [status, currentProblem, feedback]);

  const handleGameOver = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setStatus('FINISHED');

    const finalResult: GameResult = {
      score,
      totalQuestions: solvedCount + incorrectCount,
      correctAnswers: correctCount,
      history: gameHistory
    };

    const newEntry: RankingEntry = {
      name: playerName,
      score,
      date: new Date().toLocaleDateString()
    };
    const newRanking = [...ranking, newEntry].sort((a, b) => b.score - a.score).slice(0, 5);
    setRanking(newRanking);
    localStorage.setItem('rufino_ranking', JSON.stringify(newRanking));

    setIsLoadingReview(true);
    const review = await getAIReview(finalResult);
    setAiReview(review);
    setIsLoadingReview(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProblem || userInput.trim() === '' || feedback) return;

    const userVal = parseInt(userInput);
    const isCorrect = userVal === currentProblem.answer;
    
    setGameHistory(prev => [...prev, {
      problem: currentProblem.expression,
      type: currentProblem.type,
      userAnswer: userVal,
      correctAnswer: currentProblem.answer,
      isCorrect: isCorrect
    }]);

    setFeedback({ type: isCorrect ? 'correct' : 'incorrect', value: currentProblem.answer });

    if (isCorrect) {
      setScore(prev => prev + (level * 10));
      setSolvedCount(prev => prev + 1);
      setCorrectCount(prev => prev + 1);
      setTimeLeft(prev => prev + 2);
    } else {
      setScore(prev => Math.max(0, prev - 5));
      setIncorrectCount(prev => prev + 1);
      setTimeLeft(prev => Math.max(0, prev - 1));
    }

    setTimeout(() => {
      setFeedback(null);
      startNewProblem();
    }, 450);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-2 sm:p-4 bg-slate-100">
      <div className="w-full max-w-2xl bg-white rounded-[2rem] md:rounded-[3rem] shadow-2xl overflow-hidden border-[6px] md:border-[8px] border-rufinoBlue relative">
        
        <div className="bg-rufinoBlue p-4 md:p-6 text-white flex justify-between items-center border-b-[6px] border-rufinoRed">
          <div className="flex items-center gap-3 md:gap-5">
            <div className="bg-white p-1 rounded-xl shadow-lg border-2 border-rufinoRed overflow-hidden flex items-center justify-center">
               <img 
                 src="logo.png" 
                 alt="Logo Rufino" 
                 className="h-10 md:h-16 w-auto object-contain"
                 onError={(e) => { e.currentTarget.style.display = 'none'; }}
               />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xl md:text-3xl font-black tracking-tighter italic leading-none">RUFINOMATH</h1>
              <span className="text-[6px] md:text-[8px] font-bold uppercase tracking-[0.2em] text-rufinoRed bg-white px-2 py-0.5 rounded mt-1 self-start">José Cuervo IED</span>
            </div>
          </div>
          {status === 'PLAYING' && (
            <div className="bg-white/10 px-4 py-2 rounded-2xl backdrop-blur-sm border border-white/20">
              <p className="text-[8px] uppercase font-bold text-slate-300 mb-0.5">Puntos</p>
              <p className="text-xl md:text-2xl font-black leading-none">{score}</p>
            </div>
          )}
        </div>

        <div className="p-6 md:p-10 min-h-[450px] md:min-h-[500px] flex flex-col items-center justify-center relative bg-white">
          {status === 'IDLE' && (
            <div className="w-full text-center space-y-6 md:space-y-8">
              <div className="space-y-4">
                <h2 className="text-3xl md:text-5xl font-black text-rufinoBlue uppercase tracking-tight italic">¡Bienvenido!</h2>
                <div className="w-full max-w-sm mx-auto space-y-5 text-left">
                  <div className="group">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Tu Nombre</label>
                    <input 
                      type="text" value={playerName} onChange={e => setPlayerName(e.target.value)} 
                      placeholder="Escribe tu nombre..."
                      className="w-full px-5 py-4 rounded-2xl border-4 border-slate-100 focus:border-rufinoBlue focus:ring-4 focus:ring-rufinoBlue/10 outline-none text-xl font-bold transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Operaciones</label>
                    <div className="grid grid-cols-2 gap-2">
                      {['SUMA', 'RESTA', 'MULTIPLICACION', 'DIVISION', 'GENERAL'].map(cat => (
                        <button
                          key={cat} onClick={() => setSelectedCategory(cat as any)}
                          className={`px-3 py-3 rounded-xl text-[10px] font-black transition-all border-2 ${selectedCategory === cat ? 'bg-rufinoRed text-white border-rufinoRed shadow-md' : 'bg-slate-50 text-slate-500 border-slate-100 hover:bg-slate-100'}`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <button 
                onClick={startGame} disabled={!playerName.trim()}
                className="w-full max-w-sm bg-rufinoRed hover:bg-[#5a0000] disabled:bg-slate-200 text-white font-black py-5 rounded-[2.5rem] text-2xl shadow-[0_8px_0_#5a0000] active:shadow-none active:translate-y-[8px] transition-all transform uppercase tracking-widest animate-pulse-fast"
              >
                Comenzar
              </button>
            </div>
          )}

          {status === 'COUNTDOWN' && <span className="text-[10rem] md:text-[14rem] font-black text-rufinoBlue animate-bounce italic">{countdown}</span>}

          {status === 'PLAYING' && (
            <div className="w-full flex flex-col items-center">
              <div className="mb-6 md:mb-8"><CircularTimer timeLeft={timeLeft} total={initialTime} /></div>
              <div className="text-center mb-10 w-full relative h-36 flex items-center justify-center">
                {feedback && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                    {feedback.type === 'correct' ? (
                      <div className="bg-green-500 text-white rounded-full p-6 shadow-2xl scale-150 border-8 border-white animate-ping">
                        <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M5 13l4 4L19 7" /></svg>
                      </div>
                    ) : (
                      <div className="bg-rufinoRed text-white px-10 py-6 rounded-[2.5rem] shadow-2xl scale-125 border-8 border-white flex flex-col items-center">
                        <p className="text-xs uppercase font-bold text-red-100 mb-1">Era:</p>
                        <p className="text-6xl font-black">{feedback.value}</p>
                      </div>
                    )}
                  </div>
                )}
                <div className={`text-6xl md:text-8xl font-black text-rufinoBlue tracking-tighter italic transition-all duration-300 ${feedback ? 'opacity-5 blur-md scale-75' : 'opacity-100 scale-100'}`}>{currentProblem?.expression}</div>
              </div>
              <form onSubmit={handleSubmit} className="flex gap-4 justify-center w-full max-w-sm px-4">
                <input
                  ref={inputRef} type="number" inputMode="numeric" value={userInput} onChange={e => setUserInput(e.target.value)}
                  disabled={!!feedback} placeholder="?"
                  className="w-full max-w-[180px] text-5xl md:text-6xl font-black border-4 border-slate-100 rounded-[2rem] py-5 text-center focus:outline-none focus:border-rufinoBlue shadow-inner text-rufinoBlue"
                  autoComplete="off"
                />
                <button type="submit" disabled={!!feedback} className="bg-rufinoBlue text-white font-black px-10 rounded-[2rem] text-3xl shadow-[0_8px_0_#080144] active:shadow-none active:translate-y-[8px] transition-all uppercase">OK</button>
              </form>
            </div>
          )}

          {status === 'FINISHED' && (
            <div className="w-full text-center space-y-6 md:space-y-8">
              <h2 className="text-5xl md:text-6xl font-black text-rufinoRed uppercase italic tracking-tighter">TERMINASTE</h2>
              <div className="text-8xl font-black text-rufinoBlue">{score} pts</div>
              {isLoadingReview ? (
                <div className="bg-slate-50 p-6 rounded-[2rem] border-2 border-slate-100 flex flex-col items-center">
                   <div className="w-8 h-8 border-4 border-rufinoBlue border-t-transparent rounded-full animate-spin mb-3" />
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Preparando consejos...</p>
                </div>
              ) : aiReview && (
                <div className="bg-slate-50 p-6 md:p-8 rounded-[2rem] border-2 border-slate-100 text-left relative overflow-hidden">
                   <div className="absolute top-0 left-0 w-2 h-full bg-rufinoRed" />
                   <p className="text-[10px] font-black text-rufinoBlue uppercase tracking-widest mb-2">Rango: <span className="text-rufinoRed">{aiReview.rank}</span></p>
                   <p className="text-base font-bold text-slate-800 leading-tight mb-4 italic">"{aiReview.summary}"</p>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="bg-white p-4 rounded-2xl border border-slate-100">
                       <p className="text-[8px] font-black uppercase tracking-widest text-green-600 mb-1">Fortaleza</p>
                       <p className="text-xs font-bold text-slate-600">{aiReview.strength}</p>
                     </div>
                     <div className="bg-rufinoBlue/5 p-4 rounded-2xl border border-rufinoBlue/10">
                       <p className="text-[8px] font-black uppercase tracking-widest text-rufinoBlue mb-1">Para mejorar</p>
                       <p className="text-xs font-bold text-slate-700">{aiReview.advice}</p>
                     </div>
                   </div>
                </div>
              )}
              <div className="flex flex-col gap-4 w-full max-w-xs mx-auto">
                <button onClick={startGame} className="w-full bg-rufinoRed text-white font-black py-4 rounded-[1.5rem] text-xl shadow-[0_6px_0_#5a0000] active:shadow-none active:translate-y-[6px] transition-all uppercase">Reintentar</button>
                <button onClick={() => setStatus('IDLE')} className="w-full bg-white border-4 border-rufinoBlue text-rufinoBlue py-3 rounded-[1.5rem] text-lg font-black transition-all uppercase">Inicio</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;
