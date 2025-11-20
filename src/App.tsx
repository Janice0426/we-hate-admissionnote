import React, { useState, useEffect, useRef } from 'react';
import { Clipboard, Activity, AlertCircle, Stethoscope, Eraser, FileText, Send, Loader2, Key, Lock, Brain, Plus, FlaskConical, Thermometer, ChevronDown, Settings, X, Save, Trash2, FilePlus } from 'lucide-react';

// 定義範本的資料結構
interface ExampleTemplate {
  id: string;
  title: string;
  input: string;
  output: string;
}

const AdmissionNoteApp = () => {
  // --- State Management ---
  const [inputText, setInputText] = useState('');
  const [specialty, setSpecialty] = useState('General Internal Medicine');
  
  // Output States
  const [generatedNote, setGeneratedNote] = useState('');
  const [missingInfo, setMissingInfo] = useState([]);
  const [ddx, setDdx] = useState([]);
  
  // UI States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('note');
  const [showSettings, setShowSettings] = useState(false);
  
  // Settings & API Key
  const [userApiKey, setUserApiKey] = useState('');
  const [isKeySaved, setIsKeySaved] = useState(false);
  
  // --- 1. 改進後的預設範本 (無縮寫版本) ---
  const defaultExamples: ExampleTemplate[] = [
    {
      id: 'default-1',
      title: '範例 1 (胸痛 - 嚴格全稱版)',
      input: '50yo man chest pain since 2am, heavy pressure, radiates to left arm. sweating. hx htn dm. took aspirin at home.',
      output: '50 year old male with a past medical history of hypertension and type 2 diabetes mellitus presents with acute onset substernal chest pain starting at 02:00 today. The patient describes the pain as heavy pressure radiating to the left arm, associated with diaphoresis. Symptoms started while at rest. He took aspirin 81 mg one dose at home without relief. Denies dyspnea, palpitations, or syncope.\n\nVital Signs: Blood Pressure 150/90 mmHg, Heart Rate 98 beats per minute, Respiratory Rate 20 breaths per minute, Oxygen Saturation 98% on Room Air.\nPhysical Examination: Alert, diaphoretic, regular rhythm, clear lungs.\nElectrocardiogram: ST segment depression in leads V4-V6.'
    }
  ];

  // 使用陣列狀態來管理多個範本
  const [examples, setExamples] = useState<ExampleTemplate[]>(defaultExamples);

  // Specialties
  const specialties = [
    "General Internal Medicine (一般內科)",
    "Cardiology (心臟科)",
    "Surgery (一般外科)",
    "Pediatrics (小兒科)",
    "Emergency (急診)"
  ];

  // --- Effects ---
  useEffect(() => {
    const savedKey = localStorage.getItem('my_gemini_api_key');
    const savedExamplesJSON = localStorage.getItem('my_custom_examples_v2'); // 使用新 Key v2 以免衝突
    
    if (savedKey) {
      setUserApiKey(savedKey);
      setIsKeySaved(true);
    }

    if (savedExamplesJSON) {
      try {
        const parsed = JSON.parse(savedExamplesJSON);
        if (Array.isArray(parsed)) {
          setExamples(parsed);
        }
      } catch (e) {
        console.error("Failed to load examples", e);
      }
    }
  }, []);

  // 儲存設定 (現在儲存的是 JSON 陣列)
  const saveSettings = () => {
    localStorage.setItem('my_custom_examples_v2', JSON.stringify(examples));
    setShowSettings(false);
  };

  // 新增一個空範本
  const addNewExample = () => {
    setExamples([
      ...examples,
      {
        id: Date.now().toString(),
        title: '新範本 (請命名)',
        input: '',
        output: ''
      }
    ]);
  };

  // 刪除範本
  const deleteExample = (id: string) => {
    if (examples.length <= 1 && window.confirm("這是最後一個範本，確定要刪除嗎？") === false) return;
    setExamples(examples.filter(ex => ex.id !== id));
  };

  // 更新範本內容
  const updateExample = (id: string, field: keyof ExampleTemplate, value: string) => {
    setExamples(examples.map(ex => 
      ex.id === id ? { ...ex, [field]: value } : ex
    ));
  };

  // Auto-resize textarea
  const textareaRef = useRef(null);
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [inputText]);

  const handleSaveKey = () => {
    if (userApiKey.trim()) {
      localStorage.setItem('my_gemini_api_key', userApiKey);
      setIsKeySaved(true);
    }
  };

  const handleClearKey = () => {
    localStorage.removeItem('my_gemini_api_key');
    setUserApiKey('');
    setIsKeySaved(false);
  };

  const appendText = (textToAppend) => {
    const newValue = inputText + (inputText.trim() ? '\n\n' : '') + textToAppend;
    setInputText(newValue);
  };

  // --- GENERATION LOGIC ---
  const handleGenerate = async () => {
    if (!inputText.trim()) return;
    if (!userApiKey) {
      setError("請先設定 API Key");
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      let specialtyContext = `You are an experienced ${specialty} physician.`;
      
      // --- 2. 動態構建 Prompt ---
      // 將陣列中的範本轉換為 AI 讀得懂的字串格式
      const fewShotString = examples.map((ex, index) => `
      === Example ${index + 1}: ${ex.title} ===
      Input:
      "${ex.input}"

      Output Style (Strictly mimic this full-terminology style):
      "${ex.output}"
      `).join('\n\n');

      const systemPrompt = `
        ${specialtyContext}
        Your task is to convert unstructured patient notes into a formal Medical Admission Note.

        *** CRITICAL: STYLE & FORMATTING INSTRUCTIONS ***
        1. **NO ABBREVIATIONS**: The user explicitly forbids common medical abbreviations in the output note. 
           - Write "years old" instead of "yo".
           - Write "blood pressure" instead of "BP".
           - Write "history of" instead of "hx".
           - Write "without" instead of "w/o".
           - Expand ALL acronyms (e.g., "HTN" -> "hypertension", "DM" -> "diabetes mellitus").
        
        2. **FEW-SHOT LEARNING**: Below are examples of the user's preferred style. Study them carefully and mimic the sentence structure and tone.

        --- USER'S TEACHING EXAMPLES START ---
        ${fewShotString}
        --- USER'S TEACHING EXAMPLES END ---

        *** STANDARD REQUIREMENTS ***
        1. If HPI is missing timeline or qualities, note it as missing info.
        2. Differential diagnosis should be thoughtful.
        3. If input contains updates (e.g. "Lab result: ..."), integrate them into the note.

        *** OUTPUT FORMAT (JSON) ***
        Return ONLY raw JSON:
        {
          "admission_note": "The full formatted note string...",
          "missing_information": ["Question 1 (Traditional Chinese)", ...],
          "differential_diagnosis": [
            { "name": "Diagnosis", "reasoning": "Brief justification" }
          ]
        }
      `;

      const userQuery = `Input Data: ${inputText}`;

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${userApiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: userQuery }] }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { responseMimeType: "application/json" }
        }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error?.message || `API Error: ${response.status}`);
      }

      const result = await response.json();
      const contentText = result.candidates?.[0]?.content?.parts?.[0]?.text;

      if (contentText) {
        const parsedContent = JSON.parse(contentText);
        setGeneratedNote(parsedContent.admission_note);
        setMissingInfo(parsedContent.missing_information || []);
        setDdx(parsedContent.differential_diagnosis || []);
      } else {
        throw new Error("No content generated");
      }

    } catch (err) {
      console.error(err);
      setError("生成失敗，請檢查 API Key 或網路連線");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    const textArea = document.createElement("textarea");
    textArea.value = generatedNote;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
    const btn = document.getElementById('copy-btn');
    if(btn) {
        const originalText = btn.innerHTML;
        btn.innerText = 'Copied!';
        setTimeout(() => btn.innerHTML = originalText, 2000);
    }
  };

  // --- KEY ENTRY SCREEN ---
  if (!isKeySaved) {
    return (
       <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg border border-slate-200 p-8">
          <div className="flex justify-center mb-6">
            <div className="bg-blue-100 p-3 rounded-full">
              <Lock className="w-8 h-8 text-blue-600" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-center text-slate-800 mb-2">歡迎使用 AI 病歷助手</h2>
          <div className="space-y-4">
            <input 
              type="password" 
              value={userApiKey}
              onChange={(e) => setUserApiKey(e.target.value)}
              placeholder="請輸入 Gemini API Key..."
              className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <button 
              onClick={handleSaveKey}
              disabled={!userApiKey}
              className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              開始使用
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-10 relative">
      
      {/* --- 3. 改進後的 SETTINGS MODAL (卡片式列表) --- */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-xl">
              <h3 className="font-bold text-lg text-slate-800 flex items-center">
                <Settings className="w-5 h-5 mr-2 text-blue-600" />
                設定寫作風格 (Teaching Examples)
              </h3>
              <button onClick={() => setShowSettings(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
              <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-6">
                <p className="text-sm text-blue-800 font-medium mb-1">如何使用？</p>
                <p className="text-sm text-blue-600 leading-relaxed">
                  請在下方新增多個範本。每個範本代表一種情境（如胸痛、發燒）。<br/>
                  **重要**：AI 會嚴格模仿您在「理想輸出」中使用的格式。若您希望「不使用縮寫」，請確保您的範本中也不使用縮寫。
                </p>
              </div>

              {examples.map((ex, idx) => (
                <div key={ex.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden transition-all hover:shadow-md">
                  <div className="bg-slate-100 px-4 py-3 border-b border-slate-200 flex justify-between items-center">
                    <input 
                      className="bg-transparent font-bold text-slate-700 text-sm focus:outline-none focus:border-b focus:border-blue-500 w-2/3"
                      value={ex.title}
                      onChange={(e) => updateExample(ex.id, 'title', e.target.value)}
                      placeholder="範本標題 (例如: 胸痛)"
                    />
                    <button 
                      onClick={() => deleteExample(ex.id)}
                      className="text-slate-400 hover:text-red-500 p-1 rounded hover:bg-red-50 transition-colors"
                      title="刪除此範本"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wider">Input (原始資料)</label>
                      <textarea
                        className="w-full h-40 p-3 text-sm font-mono border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-slate-50 resize-none"
                        value={ex.input}
                        onChange={(e) => updateExample(ex.id, 'input', e.target.value)}
                        placeholder="貼上雜亂的原始輸入..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-emerald-600 mb-1 uppercase tracking-wider">Output (理想輸出 - 請勿縮寫)</label>
                      <textarea
                        className="w-full h-40 p-3 text-sm font-mono border border-slate-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none bg-emerald-50/30 resize-none"
                        value={ex.output}
                        onChange={(e) => updateExample(ex.id, 'output', e.target.value)}
                        placeholder="貼上您希望 AI 生成的完美病歷格式..."
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button 
                onClick={addNewExample}
                className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 font-medium hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex items-center justify-center"
              >
                <FilePlus className="w-5 h-5 mr-2" />
                新增一個範本 (Add Template)
              </button>
            </div>

            <div className="p-5 border-t border-slate-200 bg-white rounded-b-xl flex justify-end space-x-3">
              <button onClick={() => setShowSettings(false)} className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 font-medium">
                取消
              </button>
              <button onClick={saveSettings} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center shadow-sm">
                <Save className="w-4 h-4 mr-2" />
                儲存並應用
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Stethoscope className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 hidden sm:block">AI Admission Note Pro</h1>
              <h1 className="text-xl font-bold text-slate-900 sm:hidden">AI Note</h1>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button 
              onClick={() => setShowSettings(true)} 
              className="flex items-center px-3 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200"
              title="風格設定"
            >
              <Settings className="w-5 h-5 sm:mr-1.5" />
              <span className="hidden sm:inline">風格設定</span>
            </button>
            <button onClick={handleClearKey} className="text-slate-400 hover:text-red-500 p-2 rounded-md hover:bg-slate-100" title="登出 API Key">
              <Key className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* LEFT: Input */}
        <div className="flex flex-col gap-4 h-[calc(100vh-6rem)] lg:sticky lg:top-24">
          <div className="flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex-1">
            
            {/* Toolbar */}
            <div className="p-3 border-b border-slate-100 bg-slate-50 space-y-3">
              <div className="flex justify-between items-center">
                <h2 className="font-semibold flex items-center text-slate-700 text-sm">
                  <FileText className="w-4 h-4 mr-2 text-blue-600" />
                  病人資訊 (Input)
                </h2>
                <button onClick={() => setInputText('')} className="text-xs flex items-center text-slate-400 hover:text-red-500">
                  <Eraser className="w-3 h-3 mr-1" /> 清空
                </button>
              </div>
              
              {/* Specialty */}
              <div className="relative">
                 <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Activity className="h-4 w-4 text-slate-400" />
                </div>
                <select 
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="block w-full pl-10 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white cursor-pointer hover:border-blue-400"
                >
                  {specialties.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                 <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
              </div>
            </div>
            
            {/* Textarea */}
            <div className="flex-1 p-4 relative overflow-y-auto">
              <textarea
                ref={textareaRef}
                className="w-full h-full resize-none outline-none text-base leading-relaxed placeholder:text-slate-300 min-h-[200px]"
                placeholder="請輸入... (e.g. 65M, chest pain...)&#10;&#10;Tip: 點擊右上角「齒輪」可以設定多個病歷範本。"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              />
            </div>

            {/* Quick Actions */}
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex gap-2 overflow-x-auto scrollbar-hide">
              <button onClick={() => appendText("Lab Data:\n- ")} className="btn-quick">+ Lab</button>
              <button onClick={() => appendText("Vitals:\n- ")} className="btn-quick">+ Vitals</button>
              <button onClick={() => appendText("PE:\n- ")} className="btn-quick">+ PE</button>
              <style>{`.btn-quick { @apply flex items-center px-3 py-1.5 bg-white border border-slate-200 rounded-full text-xs font-medium text-slate-600 hover:border-blue-400 hover:text-blue-600 shadow-sm whitespace-nowrap transition-colors; }`}</style>
            </div>

            {/* Submit */}
            <div className="p-4 border-t border-slate-200 bg-white">
              <button
                onClick={handleGenerate}
                disabled={loading || !inputText.trim()}
                className={`w-full py-3 rounded-lg font-medium flex items-center justify-center transition-all shadow-sm ${
                  loading ? 'bg-slate-100 text-slate-400 cursor-wait' : 
                  !inputText.trim() ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 
                  generatedNote ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 
                  'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {loading ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> 思考中...</> : 
                 generatedNote ? <><Brain className="w-5 h-5 mr-2" /> 更新 (Update)</> : 
                 <><Send className="w-5 h-5 mr-2" /> 生成病歷</>}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: Output */}
        <div className="flex flex-col gap-4 h-full min-h-[600px]">
          <div className="flex bg-slate-200 p-1 rounded-lg self-start">
            <button onClick={() => setActiveTab('note')} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center ${activeTab === 'note' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>
              <FileText className="w-4 h-4 mr-2" /> Note
            </button>
            <button onClick={() => setActiveTab('analysis')} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center ${activeTab === 'analysis' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>
              <Brain className="w-4 h-4 mr-2" /> Analysis
            </button>
          </div>

          <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col relative">
            {error && (
               <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-white/90 text-red-500 p-6 text-center">
                 <AlertCircle className="w-10 h-10 mb-2" />
                 <p>{error}</p>
                 <button onClick={() => setError(null)} className="mt-4 text-sm underline">Dismiss</button>
               </div>
            )}

            <div className={`flex flex-col h-full ${activeTab === 'note' ? 'block' : 'hidden'}`}>
              <div className="p-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                 <span className="text-xs text-slate-500 font-bold">ADMISSION NOTE (FULL TERM)</span>
                 {generatedNote && (
                  <button onClick={copyToClipboard} className="text-xs bg-white border px-3 py-1 rounded-full hover:text-blue-600 flex items-center shadow-sm">
                    <Clipboard className="w-3 h-3 mr-1.5" /> Copy
                  </button>
                 )}
              </div>
              <textarea className="w-full h-full p-6 resize-none outline-none bg-transparent font-mono text-sm leading-relaxed text-slate-800" value={generatedNote} onChange={(e) => setGeneratedNote(e.target.value)} spellCheck={false} />
            </div>

            <div className={`p-4 space-y-6 overflow-y-auto ${activeTab === 'analysis' ? 'block' : 'hidden'}`}>
               {/* DDx Section */}
               <div>
                 <h3 className="text-sm font-bold text-indigo-900 mb-3">Differential Diagnosis</h3>
                 {ddx.length > 0 ? (
                   <div className="space-y-2">
                     {ddx.map((item, idx) => (
                       <div key={idx} className="bg-white p-3 rounded border border-indigo-100 shadow-sm">
                         <div className="font-bold text-slate-800">{item.name}</div>
                         <div className="text-xs text-slate-600 mt-1">{item.reasoning}</div>
                       </div>
                     ))}
                   </div>
                 ) : <div className="text-center text-slate-400 text-sm py-4">No data yet.</div>}
               </div>
               
               {/* Missing Info Section */}
               <div>
                 <h3 className="text-sm font-bold text-amber-900 mb-3">Missing Information</h3>
                 {missingInfo.length > 0 ? (
                   <ul className="space-y-2">
                     {missingInfo.map((info, idx) => (
                       <li key={idx} className="flex items-start text-sm text-amber-800 bg-amber-50 p-2 rounded cursor-pointer hover:bg-amber-100" onClick={() => { appendText(`[補充: ${info}] `); setActiveTab('note'); }}>
                         <Plus className="w-4 h-4 mr-2 mt-0.5 text-amber-500" /> {info}
                       </li>
                     ))}
                   </ul>
                 ) : <div className="text-center text-slate-400 text-sm py-4">No suggestions.</div>}
               </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AdmissionNoteApp;