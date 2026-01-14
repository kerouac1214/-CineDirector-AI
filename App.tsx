
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { AppMode, WorkMode, Shot, AnalysisReport } from './types';
import { analyzeImage, generateScript, renderShot } from './services/geminiService';

const App: React.FC = () => {
  const [appMode, setAppMode] = useState<AppMode>(AppMode.IDLE);
  const [workMode, setWorkMode] = useState<WorkMode>(WorkMode.A);
  const [outline, setOutline] = useState('');
  const [refImage, setRefImage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisReport | null>(null);
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<string>('16:9');
  const [shots, setShots] = useState<Shot[]>([]);
  const [editingShotId, setEditingShotId] = useState<number | null>(null);
  const [editingScriptId, setEditingScriptId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMsg, setLoadingMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetProjectStates = () => {
    setShots([]);
    setOutline('');
    setAnalysis(null);
    setEditingShotId(null);
    setEditingScriptId(null);
    setError(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        resetProjectStates();
        setRefImage(reader.result as string);
        processInitialAnalysis(reader.result as string);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const processInitialAnalysis = async (base64: string) => {
    setAppMode(AppMode.ANALYZING);
    setLoadingMsg("正在深度解析视觉基因...");
    try {
      const pureBase64 = base64.split(',')[1];
      const result = await analyzeImage(pureBase64);
      setAnalysis(result);
      // Try to match the analyzed ratio to our presets, or fallback to 16:9
      if (result.aspectRatio.includes('9:16')) setSelectedAspectRatio('9:16');
      else if (result.aspectRatio.includes('3:4')) setSelectedAspectRatio('3:4');
      else if (result.aspectRatio.includes('4:3')) setSelectedAspectRatio('4:3');
      else setSelectedAspectRatio('16:9');
      
      setAppMode(AppMode.SCRIPTING);
    } catch (err: any) {
      setError("分析失败: " + err.message);
      setAppMode(AppMode.IDLE);
    }
  };

  const handleGenerateScript = async () => {
    if (!refImage || !analysis) return;
    setAppMode(AppMode.ANALYZING);
    setLoadingMsg("导演正在构思镜头调度...");
    try {
      const pureBase64 = refImage.split(',')[1];
      // We pass the manually selected aspect ratio here
      const script = await generateScript(pureBase64, { ...analysis, aspectRatio: selectedAspectRatio }, workMode, outline);
      setShots(script);
      setAppMode(AppMode.SCRIPTING);
    } catch (err: any) {
      setError("脚本生成失败: " + err.message);
      setAppMode(AppMode.SCRIPTING);
    }
  };

  const startRendering = async () => {
    setAppMode(AppMode.RENDERING);
    setEditingScriptId(null);
    const newShots = [...shots];
    const pureBase64 = refImage!.split(',')[1];

    for (let i = 0; i < newShots.length; i++) {
      setLoadingMsg(`正在渲染镜头 ${i + 1}/6 ...`);
      try {
        const imageUrl = await renderShot(pureBase64, newShots[i].prompt, selectedAspectRatio);
        newShots[i] = { ...newShots[i], imageUrl };
        setShots([...newShots]);
      } catch (err) {
        console.error("Shot rendering error", err);
      }
    }
    setAppMode(AppMode.FINISHED);
  };

  const handleRegenerateShot = async (id: number) => {
    const shotIndex = shots.findIndex(s => s.id === id);
    if (shotIndex === -1 || !refImage) return;

    const updatedShots = [...shots];
    updatedShots[shotIndex] = { ...updatedShots[shotIndex], isGenerating: true };
    setShots(updatedShots);

    try {
      const pureBase64 = refImage.split(',')[1];
      const imageUrl = await renderShot(pureBase64, updatedShots[shotIndex].prompt, selectedAspectRatio);
      updatedShots[shotIndex] = { ...updatedShots[shotIndex], imageUrl, isGenerating: false };
      setShots([...updatedShots]);
      setEditingShotId(null);
    } catch (err: any) {
      setError("局部重新生成失败: " + err.message);
      updatedShots[shotIndex] = { ...updatedShots[shotIndex], isGenerating: false };
      setShots([...updatedShots]);
    }
  };

  const downloadImage = (url: string, label: string, index: number) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `cinedirector_shot_${label.replace(/\s+/g, '_')}_${index + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAll = () => {
    shots.forEach((shot, index) => {
      if (shot.imageUrl) {
        downloadImage(shot.imageUrl, shot.label, index);
      }
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const updateShotPrompt = (index: number, newPrompt: string) => {
    const newShots = [...shots];
    newShots[index].prompt = newPrompt;
    setShots(newShots);
  };

  const ratioOptions = ['9:16', '16:9', '4:3', '3:4'];

  return (
    <div className="min-h-screen pb-20">
      {/* Navigation Header */}
      <header className="sticky top-0 z-40 glass border-b border-white/10 px-6 py-4 flex justify-between items-center no-print">
        <div className="flex items-center gap-3">
          <div 
            className="w-10 h-10 bg-amber-500 rounded flex items-center justify-center text-black font-bold cursor-pointer hover:bg-amber-400 transition-colors" 
            onClick={() => window.location.reload()}
            title="重启应用"
          >CD</div>
          <h1 className="text-xl font-bold tracking-tight uppercase italic serif text-amber-500 hidden sm:block">CineDirector AI</h1>
        </div>
        <div className="flex items-center gap-4">
          {refImage && (
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="text-xs uppercase tracking-widest text-amber-500 font-bold border border-amber-500/30 px-3 py-1.5 rounded hover:bg-amber-500 hover:text-black transition-all"
            >
              更换参考图
            </button>
          )}
          <div className="text-xs uppercase tracking-widest text-white/50 font-medium hidden md:block">
            Industrial Storyboarding Engine
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 mt-12">
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileUpload} 
          className="hidden" 
          accept="image/*" 
        />

        {appMode === AppMode.IDLE && (
          <section className="flex flex-col items-center justify-center py-20 text-center animate-in fade-in duration-700">
            <h2 className="text-5xl md:text-7xl font-bold serif mb-6 leading-tight">从一张剧照开始，<br/><span className="text-amber-500">执导你的电影。</span></h2>
            <p className="text-white/60 max-w-2xl text-lg mb-10">
              上传一张参考图，由顶级导演 AI 为你推理叙事连贯的电影序列。保持角色 (CREF) 与风格 (SREF) 的工业级一致性。
            </p>
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="bg-white text-black px-10 py-4 rounded-full font-bold text-lg hover:bg-amber-500 transition-all transform hover:scale-105"
            >
              上传首张剧照
            </button>
          </section>
        )}

        {(appMode === AppMode.ANALYZING || (appMode === AppMode.RENDERING && !shots.some(s => s.imageUrl))) && (
          <div className="flex flex-col items-center justify-center py-32 space-y-6">
            <div className="w-12 h-12 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-amber-500 font-medium tracking-widest uppercase text-sm animate-pulse">{loadingMsg}</p>
          </div>
        )}

        {appMode === AppMode.SCRIPTING && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 animate-in slide-in-from-bottom-8 duration-500">
            {/* Left Column: Visual Anchor & Config */}
            <div className="space-y-6 no-print">
              <div 
                className="glass p-1 rounded-xl overflow-hidden aspect-video relative group cursor-pointer" 
                onClick={() => fileInputRef.current?.click()}
              >
                <img src={refImage!} alt="Anchor" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                   <span className="text-amber-500 text-xs font-bold uppercase tracking-widest mb-2">点击更换参考图</span>
                   <span className="text-white/40 text-[10px]">视觉锚点 (Anchor)</span>
                </div>
              </div>

              {/* Aspect Ratio Selector */}
              <div className="glass p-6 rounded-xl space-y-4">
                <h3 className="text-amber-500 font-bold uppercase tracking-wider text-xs">画面比例选择 (Aspect Ratio)</h3>
                <div className="flex gap-2">
                  {ratioOptions.map(ratio => (
                    <button
                      key={ratio}
                      onClick={() => setSelectedAspectRatio(ratio)}
                      className={`flex-1 py-2 text-xs font-bold rounded border transition-all ${
                        selectedAspectRatio === ratio 
                          ? 'bg-amber-500 text-black border-amber-500' 
                          : 'bg-white/5 text-white/60 border-white/10 hover:border-white/30'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="glass p-6 rounded-xl space-y-4">
                <h3 className="text-amber-500 font-bold uppercase tracking-wider text-xs">导演分析报告</h3>
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-white/50">原生比例</span>
                    <span className="text-white">{analysis?.aspectRatio}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-white/50">视觉风格</span>
                    <span className="text-white truncate max-w-[150px]">{analysis?.visualStyle}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-white/50">光影基调</span>
                    <span className="text-white">{analysis?.lighting}</span>
                  </div>
                </div>
              </div>

              <div className="glass p-6 rounded-xl space-y-4">
                <h3 className="text-amber-500 font-bold uppercase tracking-wider text-xs">创作模式</h3>
                <div className="flex bg-black/50 p-1 rounded-lg">
                  <button 
                    onClick={() => setWorkMode(WorkMode.A)}
                    className={`flex-1 py-2 text-xs font-bold rounded ${workMode === WorkMode.A ? 'bg-amber-500 text-black' : 'text-white/60'}`}
                  >
                    模式 A: 逻辑推理
                  </button>
                  <button 
                    onClick={() => setWorkMode(WorkMode.B)}
                    className={`flex-1 py-2 text-xs font-bold rounded ${workMode === WorkMode.B ? 'bg-amber-500 text-black' : 'text-white/60'}`}
                  >
                    模式 B: 剧本驱动
                  </button>
                </div>
                {workMode === WorkMode.B && (
                  <textarea 
                    value={outline}
                    onChange={(e) => setOutline(e.target.value)}
                    placeholder="输入故事大纲或关键情节..."
                    className="w-full h-32 bg-white/5 border border-white/10 rounded-lg p-3 text-sm focus:outline-none focus:border-amber-500/50"
                  />
                )}
                <button 
                  onClick={handleGenerateScript}
                  className="w-full bg-white text-black py-3 rounded-lg font-bold text-sm hover:bg-amber-500 transition-colors"
                >
                  {shots.length > 0 ? "重新构思脚本" : "生成导演脚本"}
                </button>
              </div>
            </div>

            {/* Right Column: Script Preview */}
            <div className="lg:col-span-2 space-y-6">
              {shots.length > 0 ? (
                <>
                  <div className="flex justify-between items-end no-print">
                    <h3 className="text-2xl font-bold serif italic">🎞️ 镜头脚本草案</h3>
                    <span className="text-xs text-white/30">共 6 个关键节拍 (支持手动修改提示词)</span>
                  </div>
                  <div className="grid gap-4">
                    {shots.map((shot, idx) => (
                      <div key={idx} className="glass p-6 rounded-xl border-l-4 border-amber-500/50 hover:border-amber-500 transition-all group relative">
                        <div className="flex justify-between mb-2">
                          <span className="text-amber-500 font-bold text-sm">【{shot.label}: {shot.angle}】</span>
                          <button 
                            onClick={() => setEditingScriptId(editingScriptId === shot.id ? null : shot.id)}
                            className="no-print text-white/30 hover:text-amber-500 transition-colors p-1"
                            title="修改该镜头的提示词"
                          >
                             <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                          </button>
                        </div>
                        <p className="text-white/80 text-sm leading-relaxed mb-4">{shot.description}</p>
                        
                        {editingScriptId === shot.id ? (
                           <div className="no-print mt-2 space-y-3 p-4 bg-white/5 rounded-lg border border-amber-500/20">
                              <div className="flex justify-between items-center">
                                <label className="text-[10px] uppercase text-amber-500 font-bold tracking-widest">编辑渲染提示词 (Edit Rendering Prompt)</label>
                                <button 
                                  onClick={() => setEditingScriptId(null)}
                                  className="text-[10px] bg-amber-500 text-black px-2 py-0.5 rounded font-bold uppercase"
                                >
                                  Done
                                </button>
                              </div>
                              <textarea 
                                className="w-full bg-black/50 border border-amber-500/30 rounded p-3 text-[12px] text-white font-mono focus:outline-none focus:border-amber-500 leading-relaxed"
                                rows={5}
                                value={shot.prompt}
                                autoFocus
                                onChange={(e) => updateShotPrompt(idx, e.target.value)}
                              />
                           </div>
                        ) : (
                          <div className="bg-black/40 p-3 rounded text-[10px] font-mono text-white/40 break-all border border-white/5">
                            Prompt: {shot.prompt}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="sticky bottom-6 flex justify-center no-print">
                    <button 
                      onClick={startRendering}
                      className="bg-amber-500 text-black px-12 py-4 rounded-full font-black uppercase tracking-widest shadow-2xl shadow-amber-500/20 hover:scale-105 transition-all"
                    >
                      确认调整并渲染全系列
                    </button>
                  </div>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-30 py-20">
                  <div className="w-16 h-16 border border-dashed border-white rounded-full mb-4 flex items-center justify-center">
                    <span className="text-2xl">🎬</span>
                  </div>
                  <p>导演正在等待您的拍摄指示...</p>
                </div>
              )}
            </div>
          </div>
        )}

        {(appMode === AppMode.RENDERING || appMode === AppMode.FINISHED) && (
          <div className="space-y-12 animate-in fade-in duration-1000">
            <div className="flex flex-col items-center text-center space-y-4">
               <h2 className="text-4xl font-bold serif italic">Cinematic Sequences</h2>
               <p className="text-white/50 max-w-xl no-print">
                 基于工业级电影标准渲染的系列剧照。所有镜头均继承了首张剧照的视觉 DNA。
               </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 print:gap-12">
              {shots.map((shot, idx) => (
                <div key={idx} className="space-y-4 group">
                  <div className={`relative glass rounded-xl overflow-hidden bg-black/40 flex items-center justify-center ${
                    selectedAspectRatio === '9:16' ? 'aspect-[9/16]' : 
                    selectedAspectRatio === '3:4' ? 'aspect-[3/4]' : 
                    selectedAspectRatio === '4:3' ? 'aspect-[4/3]' : 
                    'aspect-[16/9]'
                  }`}>
                    {shot.imageUrl && !shot.isGenerating ? (
                      <>
                        <img src={shot.imageUrl} alt={shot.label} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 no-print">
                          <button 
                            onClick={() => setEditingShotId(shot.id)}
                            className="w-40 bg-white/10 backdrop-blur-md border border-white/20 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-amber-500 hover:text-black transition-all"
                          >
                            修改镜头提示词
                          </button>
                          <button 
                            onClick={() => downloadImage(shot.imageUrl!, shot.label, idx)}
                            className="w-40 bg-amber-500/20 backdrop-blur-md border border-amber-500/30 text-amber-500 px-4 py-2 rounded-lg text-xs font-bold hover:bg-amber-500 hover:text-black transition-all"
                          >
                            下载该镜头
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center space-y-3">
                        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-[10px] uppercase tracking-widest text-white/30">
                          {shot.isGenerating ? 'Regenerating...' : 'Rendering Frame...'}
                        </span>
                      </div>
                    )}
                    <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-md px-3 py-1 rounded text-[10px] font-bold text-amber-500">
                      {shot.label}
                    </div>
                  </div>
                  
                  {editingShotId === shot.id ? (
                    <div className="p-3 bg-white/5 rounded-lg border border-amber-500/30 space-y-3 no-print">
                      <textarea 
                        className="w-full bg-black/50 border border-white/10 rounded p-2 text-[10px] text-white focus:outline-none focus:border-amber-500 font-mono"
                        rows={3}
                        value={shot.prompt}
                        autoFocus
                        onChange={(e) => updateShotPrompt(idx, e.target.value)}
                      />
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleRegenerateShot(shot.id)}
                          className="flex-1 bg-amber-500 text-black py-1.5 rounded text-[10px] font-black uppercase"
                        >
                          重新生成
                        </button>
                        <button 
                          onClick={() => setEditingShotId(null)}
                          className="flex-1 bg-white/10 text-white py-1.5 rounded text-[10px] font-bold uppercase"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="px-2">
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="text-amber-500 font-bold text-xs uppercase">{shot.angle}</h4>
                        <div className="flex items-center gap-2 no-print">
                          {shot.imageUrl && !shot.isGenerating && (
                             <>
                              <button 
                                onClick={() => setEditingShotId(shot.id)}
                                className="text-white/30 hover:text-amber-500 transition-colors flex items-center gap-1 text-[10px] font-bold uppercase tracking-tighter"
                                title="修改提示词"
                              >
                                <span>Edit Prompt</span>
                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                              </button>
                              <button 
                                onClick={() => downloadImage(shot.imageUrl!, shot.label, idx)}
                                className="text-white/30 hover:text-amber-500 transition-colors"
                                title="下载图像"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                              </button>
                             </>
                          )}
                        </div>
                      </div>
                      <p className="text-white/60 text-xs leading-relaxed line-clamp-2 print:line-clamp-none">{shot.description}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {appMode === AppMode.FINISHED && (
              <div className="flex flex-wrap justify-center gap-4 py-12 no-print">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="border border-white/20 px-8 py-3 rounded-full hover:bg-white/10 transition-colors text-sm font-bold uppercase tracking-wider"
                >
                  更换剧照开启新项目
                </button>
                <button 
                  onClick={handleDownloadAll}
                  className="bg-white text-black px-8 py-3 rounded-full font-bold hover:bg-amber-500 transition-colors text-sm shadow-xl uppercase tracking-wider"
                >
                  📥 下载所有剧照
                </button>
                <button 
                  onClick={handlePrint}
                  className="border border-amber-500/30 text-amber-500 px-8 py-3 rounded-full hover:bg-amber-500 hover:text-black transition-all text-sm font-bold uppercase tracking-widest"
                >
                  📄 导出故事板 PDF
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {error && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-red-500/90 text-white px-6 py-3 rounded-full flex items-center gap-4 shadow-2xl z-50 no-print">
          <span className="text-sm font-medium">{error}</span>
          <button onClick={() => setError(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}
    </div>
  );
};

export default App;
