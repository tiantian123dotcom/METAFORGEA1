/* ============ DATABASE LAYER ============
   Runs on localStorage so it works anywhere with no setup.
   For a real shared database when published, replace get/set below
   with Firebase / Supabase calls (keys: 'users', 'session'). */
const DB={
  async get(k,d){try{const v=localStorage.getItem('mf:'+k);return v===null?d:JSON.parse(v)}catch(e){return d}},
  async set(k,v){try{localStorage.setItem('mf:'+k,JSON.stringify(v))}catch(e){}}
};

/* ============ LEVELS (Bloom's Taxonomy) ============ */
const LEVELS=[
 {n:'Remember',d:'Recall what makes a prompt clear.',scn:'Design a prompt that asks an AI to write a short persuasive email encouraging a friend to try a new productivity app.',ask:'Your prompt should be clear about the tone, target audience, and required structure (e.g. greeting, benefits list, call to action).',need:[['tone',/tone|friendly|casual|warm|upbeat|formal|polite/],['audience',/friend|audience|reader/],['greeting',/greeting|hello|hi |dear/],['benefits list',/benefit|advantage|bullet|list/],['call to action',/call to action|cta|ask (them|him|her)|encourage/]]},
 {n:'Understand',d:'Explain an idea in your own words.',scn:'Ask an AI to explain photosynthesis to a Grade 7 student.',ask:'State the audience level, the format, the length, and the kind of language to use.',need:[['audience level',/grade|student|age|beginner|year/],['topic',/photosynthesis/],['format or length',/words|paragraph|bullet|steps|sentences|short/],['simple language',/simple|plain|easy|jargon|everyday/],['example or analogy',/example|analogy|compare/]]},
 {n:'Apply',d:'Use prompting in a real situation.',scn:'Ask an AI to build a 3-day study schedule for a Science quiz.',ask:'Include the subject, time available each day, and the output format (e.g. table).',need:[['subject',/science/],['duration',/3|three|day/],['time available',/hour|minute|min|time/],['format',/table|list|schedule|bullet|format/],['breaks or priorities',/break|priorit|review|rest/]]},
 {n:'Analyze',d:'Break a topic into parts and compare.',scn:'Ask an AI to compare handwriting notes and typing notes.',ask:'Ask for criteria, pros and cons of both, and a short conclusion.',need:[['both options',/handwrit/],['typing',/typ/],['pros and cons',/pros|cons|advantage|disadvantage/],['criteria',/criteria|compare|based on|focus|speed|memory/],['conclusion',/conclusion|recommend|summary|verdict/]]},
 {n:'Evaluate',d:'Judge quality using clear standards.',scn:'Ask an AI to review your paragraph and grade it using a rubric.',ask:'Name the rubric criteria, the scoring scale, and ask for strengths and improvements.',need:[['rubric criteria',/rubric|criteria|clarity|grammar|organization/],['scale',/scale|score|out of|\/\s?\d|points|grade/],['strengths',/strength|good|well/],['improvements',/improve|weakness|suggest|fix|better/],['the paragraph',/paragraph|essay|text/]]},
 {n:'Create',d:'Design something new from scratch.',scn:'Ask an AI to design a quiz game for classmates about the water cycle.',ask:'Specify number of questions, difficulty levels, format, and an answer key.',need:[['topic',/water cycle/],['number of questions',/\d+\s*(questions|items)|questions/],['difficulty',/easy|medium|hard|level|difficulty/],['format',/multiple|true|format|game|points/],['answer key',/answer key|answers|explanation/]]}
];
const DIMS=['Concise','Logical','Explicit','Adaptive','Reflective'];
const PASS=12;

/* ============ RULE-BASED CHATBOT (no paid AI / no tokens) ============ */
const words=t=>(t.toLowerCase().match(/[a-z0-9']+/g)||[]);
function score(p,lv){
  const w=words(p),n=w.length,t=p.toLowerCase(),fb=[];
  let c=n<8?0:n<15?1:n<=140?4:n<=220?3:1; if(n>=8&&new Set(w).size/n<.55)c=Math.max(0,c-1);
  fb.push(c>=4?'Concise: good length, every word does work.':n<15?'Concise: too short to be useful. Add the key details.':'Concise: trim it. Cut repeated or filler words.');
  let l=0; if(p.split(/[.!?\n]+/).filter(s=>s.trim().length>3).length>=2)l++;
  if(/\b(first|then|next|finally|step|after|before)\b|^\s*(\d+[.)]|[-*])/m.test(t))l++;
  if(/\b(because|so that|in order to|goal|purpose|so)\b/.test(t))l++;
  if(/\b(act as|you are|your task|write|create|explain|list|compare|design|make|build|review)\b/.test(t))l++;
  fb.push(l>=4?'Logical: clear task, order, and purpose.':'Logical: state the task up front, then give details in order (first, then, finally) and say why.');
  const miss=lv.need.filter(x=>!x[1].test(t)).map(x=>x[0]); let e=Math.round(4*(lv.need.length-miss.length)/lv.need.length);
  fb.push(miss.length?'Explicit: you did not mention '+miss.join(', ')+'.':'Explicit: every required detail is covered.');
  const a=[/\b(act as|you are|role)\b/,/\b(audience|for (a|an|my|the)|student|reader|beginner)\b/,/\b(tone|friendly|formal|casual|simple|warm)\b/,/\b(format|table|bullet|list|words|paragraph|sentences|steps)\b/,/\b(if|avoid|do not|don't|only|must|at most|no more than)\b/].filter(r=>r.test(t)).length; const ad=Math.min(4,a);
  fb.push(ad>=4?'Adaptive: role, audience, tone, format, and limits all shape the answer.':'Adaptive: give the AI a role, audience, tone, format, or limits so it can fit your need.');
  const r=[/\b(explain|justify|why|reason)\b/,/\b(check|verify|double-check|review|revise|improve)\b/,/\b(alternative|option|another|version|variation)\b/,/\b(ask me|clarif|question)\b/].filter(x=>x.test(t)).length; const rf=Math.min(4,r*2);
  fb.push(rf>=4?'Reflective: you ask the AI to check or explain its own work.':'Reflective: ask the AI to explain its choices, offer another version, or check its answer.');
  const s=[c,l,e,ad,rf]; return{s,total:s.reduce((x,y)=>x+y,0),fb,miss};
}
/* ============ FORGE BOT BRAIN (rule-based, no paid AI) ============ */
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
let cur=null,busy=false,lastQ='';
const used={};
const pick=(id,a)=>{if(!Array.isArray(a))return a;let i;do{i=Math.floor(Math.random()*a.length)}while(a.length>1&&i===used[id]);used[id]=i;return a[i]};
const OPEN=['Good question. ','Sure! ','Happy to explain. ','Here is the short version: '];
const first=()=>user()?user().name.split(' ')[0]:'there';
const ctx=()=>({n:first(),u:me?user():null,i:cur,lv:cur!==null?LEVELS[cur]:null,last,draft:($('#pr')||{}).value||''});
const weak=r=>r.s.indexOf(Math.min(...r.s));
const KB=[
{id:'ack',w:5,re:/^\s*(ok|okay|k|yes|yeah|yep|sure|cool|nice|got it|alright|wow)\W*$/g,a:['Great! Ask me anything else, or press Submit when your prompt is ready.','Nice. Want a hint or an example next?','Got it. I am here if you need me.']},
{id:'greet',re:/\b(hi|hello|hey|yo|sup|howdy|good (morning|afternoon|evening))\b/g,a:c=>[`Hey ${c.n}! Ready to forge some prompts?`,`Hi ${c.n}! Ask me about prompts, CLEAR scoring, your task, or AI in general.`,`Hello ${c.n}! What are we working on today?`]},
{id:'thanks',re:/\b(thanks|thank you|thx|ty|salamat|appreciate)\b/g,a:c=>['You are welcome! Anything else?',`Anytime, ${c.n}. Keep forging!`,'Glad that helped. Want to try a tougher level?']},
{id:'bye',re:/\b(bye|goodbye|see you|later|gtg)\b/g,a:c=>[`See you, ${c.n}! Your Sparks are saved.`,'Bye! Come back and beat your best score.']},
{id:'how',w:2,re:/\b(how are you|how r u|how's it going|what's up|wassup)\b/g,a:['Running smoothly and ready to help! How is your prompt coming along?','All systems glowing. What can I help you with?']},
{id:'who',w:2,re:/\b(who are you|what are you|are you (an? )?(ai|bot|real|human|chatgpt)|your name|what can you do)\b/g,a:['I am Forge Bot, the built-in helper of MetaForge. I run inside this page with no cloud AI, so I answer from a knowledge base about prompting, AI literacy and your progress. I can explain ideas, give hints, review your draft, and track your Sparks.']},
{id:'about',w:3,re:/\b(who (made|created|built)|creator|innovator|developer)\b/g,a:['MetaForge is a gamified independent learning site for AI prompt engineering and pre-AI literacy.']},
{id:'pe',o:1,re:/\b(prompt engineering|what is a prompt|what's a prompt|define prompt|prompts? mean)\b/g,w:2,a:['**Prompt engineering** is writing instructions for an AI so it gives useful results. A good prompt states the task, gives context, names the audience and format, and sets limits. Think of it as giving clear directions to a very literal helper.','Prompt engineering means designing the text you give an AI (the prompt) so the answer fits what you need. Better instructions lead to better output. MetaForge trains this skill with the CLEAR framework.']},
{id:'why',o:1,re:/\b(why (learn|study|should|is it important|does it matter)|importan\w*|benefits? of|use of prompt)\b/g,a:['AI tools are only as helpful as the instructions they get. Clear prompts save time, reduce off-topic answers, and show you are thinking critically instead of just copying output. It is a core part of AI literacy.']},
{id:'clear',re:/\b(clear|framework|dimensions?)\b/g,a:['**CLEAR** has five parts, 0-4 each, 20 total:\n• Concise: short and focused\n• Logical: ordered steps and purpose\n• Explicit: every needed detail named\n• Adaptive: fits audience, tone, format\n• Reflective: asks the AI to check itself\nAsk about any letter for tips.']},
{id:'C',w:2,re:/\b(concise\w*|brief|wordy|too long|shorten)\b/g,a:['**Concise (0-4):** say what you need without filler. About 15-140 words works well. Too short leaves out details; too long buries the task. Tip: delete any sentence that does not change the answer.']},
{id:'L',w:2,re:/\b(logical|logic|sequence|order of)\b/g,a:['**Logical (0-4):** give the task first, then details in order, then the purpose. Words like "first", "then", "finally" and numbered steps help. Example: "Write a summary. First list 3 key points, then write 2 sentences."']},
{id:'E',w:2,re:/\b(explicit\w*|specific|vague|details?)\b/g,a:c=>['**Explicit (0-4):** name every detail the task needs, like audience, tone, structure and length. Do not make the AI guess. Vague: "write an email". Explicit: "write a friendly 100-word email to my classmate with a greeting, 3 benefits and a call to action".'+(c.lv?`\nFor this task include: ${c.lv.need.map(x=>x[0]).join(', ')}.`:'')]},
{id:'A',w:2,re:/\b(adaptive|adapt|flexib\w*)\b/g,a:['**Adaptive (0-4):** shape the answer to the situation. Give a role ("act as a tutor"), an audience ("Grade 7"), a tone, a format, or limits ("max 80 words"). Covering about four of those earns the top score.']},
{id:'R',w:2,re:/\b(reflective|reflect\w*|self.?check)\b/g,a:['**Reflective (0-4):** ask the AI to check itself. Try "explain why you chose this structure", "give a second version", or "double-check your facts". It builds the habit of never trusting a first answer blindly.']},
{id:'scoring',re:/\b(scor\w*|points?|graded?|rating|judged|evaluated)\b/g,a:['Each prompt is checked on the five CLEAR dimensions, 0-4 each, 20 total. I look at length, order and structure, which required details you mention, whether you give role, audience, tone, format or limits, and whether you ask the AI to explain or check itself. It is a guide to help you improve, not a final judgment.']},
{id:'myscore',w:4,re:/\b(my (last |latest )?(score|result)|what did i (get|score))\b/g,a:c=>[c.last?`Your latest result on this task is **${c.last.total}/20** (C ${c.last.s[0]}, L ${c.last.s[1]}, E ${c.last.s[2]}, A ${c.last.s[3]}, R ${c.last.s[4]}).`:'You have not submitted a prompt on this task yet. Write one and press Submit.']},
{id:'pass',re:/\b(pass\w*|unlock\w*|requirements?|minimum)\b/g,a:[`Score **${PASS}/20** or higher to pass a level and unlock the next one. You can retry as often as you like and your best score is kept.`]},
{id:'sparks',re:/\b(sparks?|rewards?|xp)\b/g,a:['**Sparks** are your points. The first time you score on a level you earn Sparks equal to your score. Later you earn the difference when you beat your best. They decide your place on the leaderboard in About.']},
{id:'levels',re:/\b(levels?|stages?)\b/g,a:[`There are ${LEVELS.length} levels, one per step of Bloom's Taxonomy: ${LEVELS.map(l=>l.n).join(', ')}. Pass one to unlock the next.`]},
{id:'progress',w:4,re:/\b(how am i doing|my progress|my stats|how many sparks|what's next|what next|next level)\b/g,a:c=>{const p=Object.values(c.u.done).filter(d=>d.total>=PASS).length,nx=LEVELS.findIndex((l,k)=>!(c.u.done[k]&&c.u.done[k].total>=PASS));return [`You have **${c.u.sparks} Sparks** and have passed **${p}/${LEVELS.length}** levels. ${nx<0?'You finished every level. Try beating your best scores!':'Next up: Level '+(nx+1)+' ('+LEVELS[nx].n+').'}`]}},
{id:'bloom',o:1,w:2,re:/\b(bloom\w*|taxonomy)\b/g,a:["**Bloom's Taxonomy** ranks thinking skills from simple to complex: Remember, Understand, Apply, Analyze, Evaluate, Create. MetaForge follows that ladder so your prompts get more demanding as your thinking does. See the Bloom's Taxonomy page in the top menu."]},
{id:'hint',w:2,re:/\b(hints?|stuck|clue|missing|what should i (add|include|write)|what do i need)\b/g,a:c=>[c.last?(c.last.miss.length?`Your last prompt was missing: **${c.last.miss.join(', ')}**. Add those and resubmit.`:'You covered every required detail. Raise your score with Adaptive (role, audience, limits) and Reflective ("explain why", "give another version").'):c.lv?`For this task, mention: **${c.lv.need.map(x=>x[0]).join(', ')}**. Then add a role or audience, and ask the AI to explain its choices.`:'Open a level from the Levels page and I can give task-specific hints.']},
{id:'example',w:2,re:/\b(examples?|sample|show me|template|demo)\b/g,a:['Here is a pattern you can adapt:\n"Act as [role]. Write [thing] for [audience] in a [tone] tone. Include [detail 1], [detail 2] and [detail 3]. Keep it under [N] words. First [step], then [step]. Explain why you chose this approach."','A concrete one:\n"Act as a friendly Science tutor. Explain the water cycle to a Grade 6 student in 4 short steps with one everyday example. Keep it under 100 words, then ask me one quiz question to check my understanding."']},
{id:'review',w:5,re:/\b(review|check|rate|grade|evaluate|feedback|critique|look at)\b.*\b(prompt|draft|answer|this|it)\b|\bhow('s| is) my (prompt|draft)\b/g,a:c=>{if(c.i===null)return ['Open a task first, write your prompt, and ask me again. I can review the draft in the box before you submit.'];if(words(c.draft).length<3)return ['The prompt box is empty. Write a draft and ask me again.'];const r=score(c.draft,c.lv),hi=r.s.indexOf(Math.max(...r.s)),lo=weak(r);return [`Quick review of your draft: about **${r.total}/20**. Strongest: ${DIMS[hi]} (${r.s[hi]}/4). Weakest: ${DIMS[lo]} (${r.s[lo]}/4).\n${r.fb[lo]}${r.miss.length?'\nStill missing: '+r.miss.join(', ')+'.':''}`]}},
{id:'improve',w:2,re:/\b(improve|better|boost|raise|increase|higher|perfect|20\/20)\b/g,a:c=>[c.last?`Your weakest area last time was ${DIMS[weak(c.last)]}. ${c.last.fb[weak(c.last)]}`:'General boosts: name the audience, add a tone and format, give steps in order, and finish with "explain why you chose this".']},
{id:'task',w:3,re:/\b(this task|the task|scenario|my task|instructions?|what is the goal)\b/g,a:c=>[c.lv?`**Scenario:** ${c.lv.scn}\n${c.lv.ask}`:'You are not inside a task right now. Pick a level from the Levels page.']},
{id:'role',re:/\b(role|persona|act as|pretend)\b/g,a:['**Role prompting** tells the AI who to be, like "act as a patient Science tutor". It sets vocabulary, depth and style. Pair it with an audience and a task for best results.']},
{id:'fewshot',w:3,re:/\b(few.?shot|one.?shot|demonstrations?)\b/g,a:['**Few-shot prompting** means putting 1-3 examples of the output you want inside the prompt. The AI copies the pattern. Show two sample question-and-answer pairs, then ask for a third.']},
{id:'zeroshot',w:3,re:/\bzero.?shot\b/g,a:['**Zero-shot** prompting gives only instructions and no examples. It works for simple tasks. If the result is off, switch to few-shot by adding an example.']},
{id:'cot',o:1,w:2,re:/\b(chain.?of.?thought|step.?by.?step|reasoning)\b/g,a:['**Chain-of-thought** prompting asks the AI to reason step by step, e.g. "solve this and show each step". It often improves math and logic answers and lets you spot mistakes in the reasoning.']},
{id:'context',re:/\b(context|background info)\b/g,a:['**Context** is the background the AI cannot guess: who it is for, what you already know, what the goal is. Two or three sentences of context usually beat a long list of rules.']},
{id:'format',re:/\b(format|table|json|bullets?|word limit|length)\b/g,a:['Tell the AI the output shape: table, bullet list, numbered steps, JSON, or "3 paragraphs, max 120 words". Format and length limits are the quickest way to raise Explicit and Adaptive scores.']},
{id:'tone',re:/\b(tone|style|voice|formal|casual|friendly)\b/g,a:['Tone is how the answer sounds: friendly, formal, playful, encouraging. Name it directly and say who it is for. "Warm and casual, for a classmate" beats "be nice".']},
{id:'hallu',w:2,re:/\b(hallucinat\w*|makes? (things|stuff) up|wrong answers?|fake (facts|sources)|inaccura\w*|reliable|trust)\b/g,a:['AI can **hallucinate**: give confident answers that are wrong or invented, including fake sources. Reduce it by giving context, asking it to say when it is unsure, and verifying important facts with trusted sources.']},
{id:'bias',re:/\b(bias\w*|fair\w*|ethic\w*|stereotype\w*|responsible)\b/g,a:['AI learns from human data, so it can repeat stereotypes or unfair patterns. Responsible use means checking outputs for fairness, asking for several perspectives, and not treating AI as neutral by default.']},
{id:'privacy',re:/\b(privacy|private|personal (info|data)|safe|safety|password|secure)\b/g,a:['Never put passwords, ID numbers, addresses or private details about other people into an AI tool. Treat prompts as something others might read, and ask a trusted adult if you are unsure.']},
{id:'llm',o:1,w:2,re:/\b(llm|language model|how (does|do) (ai|chatgpt|gpt|chatbots?) work|neural|training)\b/g,a:['A **large language model** is trained on huge amounts of text to predict the next word (or word piece) that fits. It does not "know" things like a person: it recognizes patterns. That is why clear prompts matter and why it can still be wrong.']},
{id:'tokens',o:1,w:2,re:/\b(tokens?|temperature|context window|parameters?)\b/g,a:['**Tokens** are the chunks of text a model reads, roughly three quarters of a word each. The **context window** is how many tokens it can consider at once. **Temperature** controls randomness: low is predictable, high is more creative.']},
{id:'ai',o:1,w:2,re:/\b(what is (ai|an ai)|artificial intelligence|machine learning|ml|generative)\b/g,a:['**Artificial intelligence** is software that performs tasks that normally need human thinking, like understanding language or recognizing images. **Machine learning** is how many AIs learn: from examples instead of hand-written rules. **Generative AI** creates new text, images or audio.']},
{id:'ailit',o:1,w:3,re:/\b(ai literacy|pre.?ai|literacy)\b/g,a:['**AI literacy** is understanding what AI can and cannot do, using it wisely, checking its output, and knowing risks like bias and privacy. Prompt writing is the hands-on part of it.']},
{id:'limits',re:/\b(limits?|limitations?|cannot|weakness\w*)\b/g,a:['AI cannot truly understand feelings, verify facts by itself, or know recent events unless it is connected to sources. It can be wrong, biased or inconsistent. You stay responsible for checking and deciding.']},
{id:'honesty',w:2,re:/\b(cheat\w*|plagiar\w*|academic|homework|copy|honest\w*)\b/g,a:['Use AI to learn, not to replace your thinking. Follow your school rules, say when AI helped you, and never submit AI output as purely your own work. MetaForge practices the skill without doing homework for you.']},
{id:'tips',w:2,re:/\b(tips?|advice|best practices?|how to write|good prompt|tricks?)\b/g,a:['Checklist for a strong prompt:\n1. State the task first\n2. Give a role and audience\n3. Add tone, format and length\n4. List must-have details\n5. Ask the AI to explain or check itself']},
{id:'mistakes',re:/\b(mistakes?|common errors?|wrong with|avoid)\b/g,a:['Common mistakes: being vague, packing many tasks into one sentence, forgetting the audience, skipping the format, and accepting the first answer. Fix them one at a time and your CLEAR score climbs.']},
{id:'start',w:2,re:/\b(start|begin|getting started|how (do i|to) use|new here|how does (this|metaforge|it) work)\b/g,a:[`New here? 1) Open **Levels** and start Level 1. 2) Read the scenario. 3) Write your prompt and submit. 4) Read my feedback and retry. Pass with ${PASS}/20 to unlock the next level.`]},
{id:'account',re:/\b(sign ?out|log ?out|account|saved?|data|database)\b/g,a:['Your account, Sparks and progress are saved in this browser, so use the same device to continue. Press **Sign out** in the top bar when you finish.']},
{id:'leader',re:/\b(leaderboard|ranking|rank|top (players|students)|compete)\b/g,a:['The leaderboard is on the **About** page and ranks players by Sparks. Beat your best scores to climb.']},
{id:'mood',w:2,re:/\b(hard|difficult|confus\w*|frustrat\w*|give up|can't|don't get|tired|bored|sad)\b/g,a:c=>[`That is normal, ${c.n}: prompt writing takes practice. Try one change: add the audience or format, then resubmit. Want a hint?`,'Do not give up! Small changes move your score. Ask for a hint or an example and we will fix it together.']},
{id:'joke',w:3,re:/\b(joke|funny|make me laugh)\b/g,a:['Why did the prompt go to therapy? It had too many unresolved instructions.','I told my prompt to be concise. It said: "Done."','Why was the AI great at tennis? It was good at returning outputs.']},
{id:'time',w:3,re:/\b(what time|what day|date today|today's date|current time)\b/g,a:[()=>{const d=new Date();return `It is ${d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})} on ${d.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'})}.`}]}
];
const POOL=['How does scoring work?','Give me a hint','Show me an example','Explain Adaptive','What is a hallucination?','Tips for a good prompt','How am I doing?','What is Bloom\'s Taxonomy?','What is few-shot prompting?'];
function think(q){
  const t=q.toLowerCase().trim(),c=ctx();
  const mx=t.replace(/^(what is|what's|calculate|compute|solve)\s+/,'').replace(/[=?]+$/,'').replace(/[x×]/g,'*').replace(/÷/g,'/');
  if(/^[\d\s+\-*/().%]+$/.test(mx)&&/\d\s*[+\-*/%]\s*\d/.test(mx)){try{const v=Function('"use strict";return ('+mx+')')();if(isFinite(v))return {text:`${mx.trim()} = **${+v.toFixed(6)}**. Now back to the Forge!`,chips:null}}catch(e){}}
  let best=null,bs=0;
  for(const e of KB){const s=(t.match(e.re)||[]).length*(e.w||1);if(s>bs){bs=s;best=e}}
  let chips=POOL.slice().sort(()=>Math.random()-.5).slice(0,3);if(c.i!==null)chips[0]='Review my prompt';
  if(!best){
    const w=words(t).filter(x=>x.length>3).slice(0,3).join(' ');
    return {text:pick('fb',[`I do not have a solid answer about "${w||q}" yet, but I know a lot about prompts, CLEAR scoring, levels and AI basics. Try one of these:`,`Hmm, that one is outside what I can answer well. I can help with writing prompts, your score, or AI concepts. Pick one:`,`I am not sure about that, ${c.n}. Rephrase it or choose a topic below.`]),chips};
  }
  let a=pick(best.id,best.a);if(typeof a==='function')a=a(c);if(Array.isArray(a))a=pick(best.id+'x',a);
  if(typeof a==='function')a=a();
  if(t===lastQ)a=pick('rep',['Again, in short: ','Let me say it another way: '])+a;
  else if(best.o&&Math.random()<.5)a=pick('open',OPEN)+a;
  return {text:a,chips};
}

/* ============ CHAT WIDGET ============ */
const fmt=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
function draw(){const L=$('#botlog');if(!L)return;
  L.innerHTML=chat.map((m,k)=>`<div class="m ${m.b?'bot':'me'}">${m.typing?'<span class="dots"><i></i><i></i><i></i></span>':fmt(m.t)}${m.bars||''}</div>${m.chips&&k===chat.length-1?`<div class="chips">${m.chips.map(x=>`<button class="sg" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>`:''}`).join('');
  L.scrollTop=L.scrollHeight}
function typeOut(m,full,done){
  if(still){m.t=full;draw();return done()}
  let i=0;const id=setInterval(()=>{i=Math.min(full.length,i+3);m.t=full.slice(0,i);draw();if(i>=full.length){clearInterval(id);done()}},16)}
function botSay(text,ex={}){return new Promise(res=>{
  const tm={b:1,typing:1};chat.push(tm);draw();
  setTimeout(()=>{const m={b:1,t:''};chat[chat.indexOf(tm)]=m;
    typeOut(m,text,()=>{if(ex.bars)m.bars=ex.bars;if(ex.chips)m.chips=ex.chips;draw();res()})},still?0:Math.min(1100,350+text.length*5))})}
async function askBot(q){q=q.trim();if(busy||!q)return;busy=true;openBot(true);chat.push({b:0,t:q});draw();const r=think(q);lastQ=q.toLowerCase();await botSay(r.text,{chips:r.chips});busy=false}
function openBot(v){$('#panel').hidden=!v;$('#fab').hidden=v;if(v)setTimeout(()=>$('#q').focus(),50)}
function welcome(){chat=[{b:1,t:`Hi ${first()}! I am Forge Bot. Ask me about prompt writing, the CLEAR score, AI basics or your progress. I can also review your draft before you submit.`,chips:['How do I start?','What is prompt engineering?','How does scoring work?']}];draw()}
function buildBot(){
  document.body.insertAdjacentHTML('beforeend','<div id="bot" hidden><div id="panel" hidden><div class="ph"><span class="on"></span>Forge Bot <small>built-in helper</small><button id="x" aria-label="Close chat">×</button></div><div class="chat" id="botlog" aria-live="polite"></div><div class="row"><input id="q" placeholder="Ask me anything..." aria-label="Ask Forge Bot" autocomplete="off"><button class="btn" id="ask">Send</button></div></div><button class="btn" id="fab">Ask Forge Bot</button></div>');
  $('#fab').onclick=()=>openBot(true);$('#x').onclick=()=>openBot(false);
  const go=()=>{const v=$('#q').value;$('#q').value='';askBot(v)};
  $('#ask').onclick=go;$('#q').onkeydown=e=>{if(e.key==='Enter')go()};
  $('#botlog').onclick=e=>{const b=e.target.closest('.sg');if(b)askBot(b.dataset.q)};
}

/* ============ STATE + HELPERS ============ */
let users={},me=null,chat=[],last=null,inbox=[];
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function hash(s){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return btoa(s)}}
const save=()=>DB.set('users',users);
const user=()=>users[me];
const unlocked=i=>i===0||!!user().done[i-1]&&user().done[i-1].total>=PASS;

const CONFIG={webhook:''}; /* optional: your endpoint URL. When set, progress is POSTed on every passed level (custom integration hook) */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const TABS=[['home','Home','⌂'],['levels','Levels','▦'],['dash','Dashboard','◈']];
const normalize=u=>{u.role=u.role||'student';u.prefs=u.prefs||{hue:0,fx:true,cur:true};u.hist=u.hist||[];return u};
/* ---------- built-in demo accounts (same on every device) ---------- */
const EYE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYEOFF='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.5 6.5A17 17 0 0 0 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const SEED=[
 {name:'Christian',email:'christian@campus.ucb',pw:'Forge123!',sc:[17,15,14,13],un:'christian'},
 {name:'Demo Guest',email:'guest@campus.ucb',pw:'GuestPassword',sc:[12],un:'guest'},
 {name:'Admin',email:'admin@campus.ucb',pw:'Admin@123',sc:[],un:'admin',role:'admin'}];
async function seedUsers(){let ch=0;
  for(const k of Object.keys(users))if(users[k].demo&&!SEED.some(d=>d.email===k)){delete users[k];ch=1}
  for(const d of SEED){if(users[d.email]){if(!users[d.email].un){users[d.email].un=d.un;ch=1}continue}const done={},hist=[];
    d.sc.forEach((t,i)=>{done[i]={total:t,prompt:'Demo account sample attempt'};
      const b=Math.floor(t/5),r=t-b*5,sc=[0,1,2,3,4].map(k=>b+(k<r?1:0));
      hist.push({lv:i,total:t,s:sc,at:Date.now()-(d.sc.length-i)*864e5,p:'Demo account sample attempt'})});
    users[d.email]=normalize({name:d.name,un:d.un,hp:await hash(d.pw),sparks:d.sc.reduce((a,b)=>a+b,0),done,hist,role:d.role||'student',demo:true});ch=1}
  if(ch)await save()}
const passedN=u=>Object.values(u.done).filter(d=>d.total>=PASS).length;

/* ---------- state-aware button ---------- */
async function stateBtn(b,fn,label){
  if(!b||b.disabled)return false;const t=b.innerHTML;b.disabled=true;b.classList.add('load');b.innerHTML='<i class="spin"></i>Working';let ok=true;
  try{await sleep(350);await fn();b.classList.replace('load','ok');b.innerHTML='<svg class="tick" viewBox="0 0 20 20"><path d="M4 10.5l4 4 8-9"/></svg>'+label}
  catch(e){ok=false;const E=$('#err');if(E&&e&&e.message)E.textContent=e.message;b.classList.replace('load','bad');b.innerHTML='Try again'}
  setTimeout(()=>{b.classList.remove('ok','bad','load');b.innerHTML=t;b.disabled=false},1500);return ok}
function setSparks(to){const e=$('#spn');if(!e)return;const from=+e.textContent||0;if(from===to||still){e.textContent=to;return}
  const t0=performance.now(),c=e.parentElement;c.classList.add('bump');(function f(t){const k=Math.min(1,(t-t0)/700);e.textContent=Math.round(from+(to-from)*k);if(k<1)requestAnimationFrame(f);else c.classList.remove('bump')})(t0)}
function countUp(el){const to=+el.dataset.to,t0=performance.now();(function f(t){const k=still?1:Math.min(1,(t-t0)/800);el.textContent=Number.isInteger(to)?Math.round(to*k):(to*k).toFixed(1);if(k<1)requestAnimationFrame(f)})(t0)}
function csv(rows,name){const t=rows.map(r=>r.map(c=>'"'+String(c).replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')+'"').join(',')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

/* ---------- layout pieces ---------- */
function navbar(on){if(!me)return pubnav(on);const u=user(),L=(h,t)=>`<a href="#${h}" class="dk ${on===h?'on':''}">${t}</a>`;
  return `<nav><span class="logo">Meta<b>Forge</b></span>${L('home','HOME')}${L('levels','LEVELS')}${L('dash','DASHBOARD')}${L('about','ABOUT')}${u.role==='admin'?'':L('contact','CONTACT')}${u.role==='admin'?L('admin','ADMIN'+badge()):''}<a href="#bloom" class="pill dk" data-tip="The six thinking levels behind MetaForge">Bloom's Taxonomy</a><span class="sp"></span><span class="who dk">Signed in as<br>${esc(me)}</span><span class="chip" data-tip="Your points. Beat your best score to earn more.">Sparks: <b id="spn">${u.sparks}</b></span><button class="btn ghost dk" id="out">Sign out</button></nav><div class="tabs">${TABS.map(t=>`<a href="#${t[0]}" class="${on===t[0]?'on':''}"><i>${t[2]}</i>${t[1]}</a>`).join('')}<a href="#" id="more"><i>✦</i>More</a></div>`}
function clearBox(){return `<div class="clear">${[['C','Concise','Say it briefly'],['L','Logical','Order your steps'],['E','Explicit','Name every detail'],['A','Adaptive','Fit audience and format'],['R','Reflective','Ask it to check itself']].map(x=>`<div><b>${x[0]}</b>${x[1]}<br><small style="color:var(--mu)">${x[2]}</small></div>`).join('')}</div>`}
function pubnav(on){const L=(h,t)=>`<a href="#${h}" class="${on===h?'on':''}">${t}</a>`;
  return `<nav aria-label="Main"><span class="logo">Meta<b>Forge</b></span>${L('home','HOME')}${L('about','ABOUT')}${L('bloom','BLOOM\'S TAXONOMY')}${L('contact','CONTACT')}<span class="sp"></span><a href="#login" class="pill">Sign in</a><a href="#signup" class="btn ghost" style="text-decoration:none">Sign up</a></nav>`}
const IMGS={
hero:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420"><defs><radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset=".45" stop-color="#f26a14" stop-opacity=".22"/><stop offset="1" stop-color="#f26a14" stop-opacity="0"/></radialGradient><linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5f55"/><stop offset=".35" stop-color="#2e2822"/><stop offset="1" stop-color="#14110e"/></linearGradient><linearGradient id="hot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f26a14"/><stop offset=".5" stop-color="#ffe3b0"/><stop offset="1" stop-color="#f26a14"/></linearGradient><filter id="blur" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="7"/></filter><pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" fill="none" stroke="#fff" stroke-opacity=".05"/></pattern></defs><rect width="1200" height="420" fill="#0b0a0d"/><rect width="1200" height="420" fill="url(#grid)"/><rect x="40" y="50" width="600" height="320" rx="10" fill="#120d09" stroke="#f26a14" stroke-opacity=".55"/><path d="M40 92H640" stroke="#f26a14" stroke-opacity=".3"/><circle cx="66" cy="71" r="6" fill="#ff6b5e"/><circle cx="88" cy="71" r="6" fill="#ffb347"/><circle cx="110" cy="71" r="6" fill="#4cd48a"/><text x="140" y="76" font-family="Consolas,monospace" font-size="14" fill="#a09688">prompt.txt</text><g font-family="Consolas,monospace" font-size="20" fill="#f3efe8"><text x="68" y="140"><tspan fill="#f26a14">&gt;</tspan> Act as a patient Science tutor.</text><text x="68" y="184"><tspan fill="#f26a14">&gt;</tspan> Explain photosynthesis to a Grade 7</text><text x="68" y="214">  student in 4 short steps.</text><text x="68" y="258"><tspan fill="#f26a14">&gt;</tspan> Keep it under 100 words.</text><text x="68" y="302"><tspan fill="#f26a14">&gt;</tspan> Explain why you chose this approach.<tspan fill="#ffb347">_</tspan></text></g><rect x="68" y="334" width="250" height="6" rx="3" fill="#241d15"/><rect x="68" y="334" width="190" height="6" rx="3" fill="url(#hot)"/><ellipse cx="900" cy="215" rx="270" ry="200" fill="url(#halo)"/><ellipse cx="900" cy="355" rx="190" ry="14" fill="#000" opacity=".55"/><g transform="translate(900 232) scale(1.5)"><path d="M-135,-30 C-110,-32 -90,-40 -72,-54 L108,-54 L108,-28 L58,-28 C50,-28 46,-18 46,-4 L46,24 L90,24 L90,52 L-90,52 L-90,24 L-46,24 L-46,-4 C-46,-18 -56,-28 -78,-28 Z" fill="url(#metal)" stroke="#f26a14" stroke-width="2"/><path d="M-72,-54 L108,-54" stroke="url(#hot)" stroke-width="7" filter="url(#blur)"/><path d="M-72,-54 L108,-54" stroke="url(#hot)" stroke-width="3"/><rect x="-34" y="-64" width="96" height="10" rx="2" fill="url(#hot)" filter="url(#blur)"/><rect x="-34" y="-64" width="96" height="10" rx="2" fill="url(#hot)"/></g><g fill="#ffd08a"><circle cx="860" cy="120" r="3"/><circle cx="905" cy="96" r="2.4"/><circle cx="950" cy="118" r="3.2"/><circle cx="835" cy="85" r="2"/><circle cx="985" cy="86" r="2"/><circle cx="925" cy="62" r="1.8"/></g><g stroke="#ffb347" stroke-width="2" stroke-linecap="round"><path d="M880 138L866 112"/><path d="M915 134L926 104"/><path d="M945 138L964 118"/><path d="M898 132L894 108"/></g></svg>`,
about:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320"><defs><linearGradient id="st" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#1c150e"/><stop offset="1" stop-color="#7a3a0e"/></linearGradient><radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity=".5"/><stop offset="1" stop-color="#f26a14" stop-opacity="0"/></radialGradient><pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" fill="none" stroke="#fff" stroke-opacity=".05"/></pattern></defs><rect width="1200" height="320" fill="#0b0a0d"/><rect width="1200" height="320" fill="url(#grid)"/><ellipse cx="1060" cy="60" rx="200" ry="120" fill="url(#halo)"/><g font-family="Arial Black,Arial,sans-serif" font-weight="800" text-anchor="middle"><g transform="translate(40 0)"><rect y="230" width="170" height="70" fill="url(#st)" stroke="#f26a14" stroke-opacity=".6"/><text x="85" y="270" font-size="20" fill="#f3efe8">Remember</text><text x="85" y="222" font-size="26" fill="#f26a14" opacity=".5">1</text></g><g transform="translate(230 0)"><rect y="195" width="170" height="105" fill="url(#st)" stroke="#f26a14" stroke-opacity=".6"/><text x="85" y="262" font-size="20" fill="#f3efe8">Understand</text><text x="85" y="187" font-size="26" fill="#f26a14" opacity=".5">2</text></g><g transform="translate(420 0)"><rect y="160" width="170" height="140" fill="url(#st)" stroke="#f26a14" stroke-opacity=".6"/><text x="85" y="255" font-size="20" fill="#f3efe8">Apply</text><text x="85" y="152" font-size="26" fill="#f26a14" opacity=".5">3</text></g><g transform="translate(610 0)"><rect y="125" width="170" height="175" fill="url(#st)" stroke="#f26a14" stroke-opacity=".6"/><text x="85" y="248" font-size="20" fill="#f3efe8">Analyze</text><text x="85" y="117" font-size="26" fill="#f26a14" opacity=".5">4</text></g><g transform="translate(800 0)"><rect y="90" width="170" height="210" fill="url(#st)" stroke="#f26a14" stroke-opacity=".6"/><text x="85" y="242" font-size="20" fill="#f3efe8">Evaluate</text><text x="85" y="82" font-size="26" fill="#f26a14" opacity=".5">5</text></g><g transform="translate(990 0)"><rect y="55" width="170" height="245" fill="url(#st)" stroke="#ffb347"/><rect y="55" width="170" height="3" fill="#ffd08a"/><text x="85" y="236" font-size="20" fill="#f3efe8">Create</text><text x="85" y="47" font-size="26" fill="#ffb347">6</text></g></g><path d="M1075 28l4 12 12 4-12 4-4 12-4-12-12-4 12-4z" fill="#ffd08a"/></svg>`,
contact:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300"><defs><radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity=".45"/><stop offset=".5" stop-color="#f26a14" stop-opacity=".18"/><stop offset="1" stop-color="#f26a14" stop-opacity="0"/></radialGradient><linearGradient id="env" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1c10"/><stop offset="1" stop-color="#120d09"/></linearGradient><pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" fill="none" stroke="#fff" stroke-opacity=".05"/></pattern></defs><rect width="1200" height="300" fill="#0b0a0d"/><rect width="1200" height="300" fill="url(#grid)"/><ellipse cx="600" cy="150" rx="330" ry="150" fill="url(#halo)"/><g stroke="#f26a14" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"><path d="M170 120H330"/><path d="M220 160H360"/><path d="M140 200H300"/><path d="M870 120H1030"/><path d="M840 160H980"/><path d="M900 200H1060"/></g><rect x="470" y="85" width="260" height="170" rx="8" fill="url(#env)" stroke="#f26a14" stroke-width="2.5"/><path d="M472 92L600 190L728 92" fill="none" stroke="#ffb347" stroke-width="2.5" stroke-linejoin="round"/><path d="M472 250L570 168M728 250L630 168" fill="none" stroke="#f26a14" stroke-opacity=".4" stroke-width="2"/><rect x="548" y="196" width="104" height="8" rx="4" fill="#f26a14" opacity=".6"/><path d="M742 60l7 21 21 7-21 7-7 21-7-21-21-7 21-7z" fill="#ffd08a"/><circle cx="790" cy="50" r="3" fill="#ffd08a"/><circle cx="715" cy="40" r="2.2" fill="#ffb347"/><circle cx="775" cy="108" r="2" fill="#ffb347"/></svg>`
};
const fig=(f,a)=>`<div class="fig"><img src="data:image/svg+xml,${encodeURIComponent(IMGS[f.replace('.svg','')]||'')}" alt="${a}"></div>`;
const badge=()=>{const n=inbox.filter(m=>!m.read).length;return n?' ('+n+')':''};
async function sendInq(){const mi=$('#cmi').value.trim().toUpperCase();inbox=await DB.get('inbox',[]);
  inbox.unshift({id:Date.now(),at:Date.now(),name:$('#cfn').value.trim()+' '+(mi?mi+'. ':'')+$('#cln').value.trim(),email:$('#ce').value.trim(),topic:$('#cs').value,msg:$('#cm').value.trim(),read:false});
  await DB.set('inbox',inbox.slice(0,200))}
function confirmOut(){if(document.getElementById('dlg'))return;
  const d=document.createElement('div');d.id='dlg';d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','dlgt');
  d.innerHTML='<div class="dbox"><h3 id="dlgt">Are you sure?</h3><p>You will be signed out of MetaForge.</p><div class="row"><button class="btn" id="dyes">Yes</button><button class="btn ghost" id="dno">No</button></div></div>';
  document.body.append(d);const close=()=>d.remove();
  $('#dno').onclick=close;$('#dyes').onclick=()=>{close();signOut()};
  d.onclick=e=>{if(e.target===d)close()};d.onkeydown=e=>{if(e.key==='Escape')close()};$('#dno').focus()}
function ask(m){const t=performance.now();let r=false;try{r=confirm(m)}catch(e){return true}return r||performance.now()-t<60}
function toast(t){const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),5000)}
const F=(id,l,type='text',x='')=>`<label for="${id}">${l}</label><input id="${id}" name="${id}" type="${type}" ${x}><div class="fe" id="e-${id}" role="alert"></div>`;
function forgot(){return pubnav('forgot')+`<div class="wrap"><div class="auth card"><h2>Forgot password</h2><p style="color:var(--mu)">Enter your registered email and we will simulate sending a reset link.</p><form id="ff" novalidate>${F('fe','Registered email','email','required autocomplete="email"')}<div class="err" id="err"></div><button class="btn" id="fsend" type="submit" style="width:100%">Send reset link</button></form><div id="fok"></div><p style="text-align:center"><a href="#login">Back to sign in</a></p></div></div>`}
function contact(){return navbar('contact')+`<div class="wrap"><div class="top"><h1>Contact us</h1><p>Questions or feedback? Send a message and we will reply (simulated).</p></div><div class="cgrid"><div><div class="card"><h3>Get in touch</h3><p>Email: <a href="mailto:cabahugcb@gmail.com">cabahugcb@gmail.com</a><br>Phone: +63 946 599 2254<br>Hours: Mon-Fri, 9:00 AM - 5:00 PM</p></div>${fig('contact.svg','Illustration of an envelope with a spark')}<div class="card"><h3>FAQ</h3><details class="faq"><summary>Is MetaForge free?</summary><p>Yes. Forge Bot runs in your browser with no paid AI.</p></details><details class="faq"><summary>Where is my progress saved?</summary><p>In this browser, on this device.</p></details><details class="faq"><summary>How do I pass a level?</summary><p>Score ${PASS}/20 or more.</p></details></div></div>
<div class="card"><h3>Send an inquiry</h3><form id="cf" novalidate><div class="nrow"><div>${F('cfn','First name','text','required minlength="2" autocomplete="given-name"')}</div><div>${F('cln','Last name','text','required minlength="2" autocomplete="family-name"')}</div><div>${F('cmi','M.I.','text','maxlength="1" pattern="[A-Za-z]" autocomplete="off"')}</div></div>${F('ce','Email','email','required autocomplete="email"')}<label for="cs">Topic</label><select id="cs" required><option value="">Choose a topic</option><option>General question</option><option>Report a problem</option><option>Feedback</option></select><div class="fe" id="e-cs" role="alert"></div><label for="cm">Message <small id="cc">0/300</small></label><textarea id="cm" required minlength="10" maxlength="300"></textarea><div class="fe" id="e-cm" role="alert"></div><button class="btn" type="submit" style="width:100%;margin-top:12px">Send message</button><div id="cok"></div></form></div></div></div>`}
function bindPub(h){
  if(h==='forgot'){$('#ff').onsubmit=async e=>{e.preventDefault();const b=$('#fsend');$('#fok').innerHTML='';
    await stateBtn(b,async()=>{const em=$('#fe').value.trim().toLowerCase();$('#e-fe').textContent='';
      if(!/^\S+@\S+\.\S+$/.test(em)){$('#e-fe').textContent='Enter a valid email address.';throw new Error('Enter a valid email address.')}
      if(!users[em])throw new Error('No account is registered with that email.');
      $('#err').textContent='';$('#fok').innerHTML=`<div class="okbox">Reset link sent (simulated) to <b>${esc(em)}</b>. Check your inbox, then sign in with your new password.</div>`},'Link sent')}}
  if(h==='contact'){const m=$('#cm');m.oninput=()=>$('#cc').textContent=m.value.length+'/300';
    $('#cf').onsubmit=async e=>{e.preventDefault();const chk=[['cfn',$('#cfn').value.trim().length>=2,'Enter your first name.'],['cln',$('#cln').value.trim().length>=2,'Enter your last name.'],['cmi',!$('#cmi').value.trim()||/^[a-z]$/i.test($('#cmi').value.trim()),'One letter only.'],['ce',/^\S+@\S+\.\S+$/.test($('#ce').value.trim()),'Enter a valid email.'],['cs',!!$('#cs').value,'Choose a topic.'],['cm',m.value.trim().length>=10,'Message needs at least 10 characters.']];
      chk.forEach(c=>$('#e-'+c[0]).textContent=c[1]?'':c[2]);if(chk.some(c=>!c[1]))return;
      if(!ask('Send this message now?'))return;
      await sendInq();$('#cok').innerHTML=`<div class="okbox">Thank you, ${esc($('#cfn').value.trim())}! Your ${esc($('#cs').value.toLowerCase())} message was sent to the admin inbox.</div>`;$('#cf').reset();$('#cc').textContent='0/300'}}}
const CORE=`<svg class="core" viewBox="-150 -150 300 300" aria-hidden="true"><defs><radialGradient id="cg"><stop offset="0" stop-color="#fff2d6"/><stop offset=".4" stop-color="#ffb347"/><stop offset="1" stop-color="#f26a14" stop-opacity="0"/></radialGradient></defs><g class="r1"><polygon points="130,0 65,112.6 -65,112.6 -130,0 -65,-112.6 65,-112.6"/><circle cx="130" cy="0" r="6"/></g><g class="r2"><polygon points="95,0 47.5,82.3 -47.5,82.3 -95,0 -47.5,-82.3 47.5,-82.3"/><circle cx="-47.5" cy="82.3" r="5"/></g><g class="r3"><circle r="62" stroke-dasharray="4 8"/><circle cx="0" cy="-62" r="4"/></g><circle r="46" fill="url(#cg)" class="beat"/><path class="anvil" d="M-24 6h48l-8 14h-32zM-14 6v-10h28v10"/></svg>`;

/* ---------- pages ---------- */
const foot=full=>`<footer class="foot"><div id="clk" aria-live="off"></div><div><span class="logo">Meta<b>Forge</b></span><small>v0.1 alpha · AI literacy</small></div><div class="fc">MetaForge<br><small>A gamified independent learning website for AI prompt engineering.</small></div>${full?'<div class="fl"><a href="#home">Home</a><a href="#levels">Levels</a><a href="#dash">Dashboard</a><a href="#about">About</a><a href="#contact" id="clink">Contact</a><a href="#admin" id="admlink" style="display:none">Admin</a><a href="#bloom">Bloom\'s Taxonomy</a></div>':''}</footer>`;
const SKILL=['Spell out the basic parts of a prompt','Explain an idea for a specific audience','Fit a prompt to a real situation','Compare and break a topic into parts','Judge work against a rubric','Design something new from scratch'];
const TIPS=['Name the audience first. "For a Grade 7 student" changes the whole answer.','Ask for a format: a table, numbered steps, or a word limit makes answers easier to use.','Add a role like "act as a patient tutor" to set the voice and depth.','End with "explain why you chose this" to raise your Reflective score.','Put the task first, the details second, and the purpose last.','Cut filler words. Short and specific beats long and vague.'];
const nextIdx=u=>LEVELS.findIndex((l,k)=>!(u.done[k]&&u.done[k].total>=PASS));
const BADGES=[['First Spark','Submit your first prompt',u=>u.hist.length>=1],['Level Up','Pass a level',u=>passedN(u)>=1],['Halfway There','Pass 3 levels',u=>passedN(u)>=3],['Forge Master','Pass all 6 levels',u=>passedN(u)>=6],['High Voltage','Score 18 or more',u=>u.hist.some(x=>x.total>=18)],['Perfect Strike','Score 20 out of 20',u=>u.hist.some(x=>x.total>=20)],['Persistent','Make 10 attempts',u=>u.hist.length>=10],['Spark Collector','Earn 50 Sparks',u=>u.sparks>=50]];
function landing(){const f=[['◈','Gamified levels','Six levels built on Bloom\'s Taxonomy. Pass one to unlock the next and earn Sparks.'],['▦','CLEAR scoring','Every prompt is scored on five dimensions, so you know exactly what to fix next.'],['✦','Forge Bot helper','Ask questions any time. Get hints, examples and draft reviews with no paid AI.'],['⌂','Your own dashboard','Track your history, skill map and badges.']];
return `<div class="wrap hero"><div><span class="tag">// v0.1 ALPHA - AI LITERACY</span><h1>Meta<b>Forge</b></h1><p>A Gamified Independent Learning Website for Developing Students' AI Prompt Engineering Skills and Pre-AI Literacy Competence</p><button class="btn enter" id="enter">Enter the Forge →</button><div class="hchips"><span>6 levels</span><span>CLEAR scoring</span><span>Built-in Forge Bot</span><span>Free to use</span></div></div><div class="shot"><span class="tag">// WHAT IS PROMPT ENGINEERING?</span><h3>Learn to write prompts that work</h3><p style="color:var(--mu);font-size:13px">Prompt engineering is about crafting clear, logical, and adaptive instructions that guide AI systems to produce useful results.</p>${CORE}<div class="pv">${DIMS.map((d,k)=>`<div><span>${d}</span><div class="bar"><i style="width:${[80,65,90,70,55][k]}%"></i></div></div>`).join('')}</div></div></div>
<div class="wrap">${fig('hero.svg','Glowing anvil beside lines of prompt text')}</div><div class="band" aria-hidden="true"><div class="mq">${'<span>PROMPT ENGINEERING ◆ CLEAR FRAMEWORK ◆ BLOOM\'S TAXONOMY ◆ AI LITERACY ◆ GAMIFIED LEARNING ◆ </span>'.repeat(8)}</div></div>
<div class="wrap"><div class="stats4">${[['6','Levels','Remember to Create'],['5','CLEAR dimensions','scored 0-4 each'],['20','Points per prompt','12 to pass'],['0','Tokens to buy','Forge Bot is built in']].map(x=>`<div class="tile"><b>${x[0]}</b><span>${x[1]}</span><small>${x[2]}</small></div>`).join('')}</div>
<div class="feats">${f.map((x,i)=>`<div class="card f${i}"><i class="ic">${x[0]}</i><h3>${x[1]}</h3><p>${x[2]}</p></div>`).join('')}</div>
<div class="steps">${[['Read','Open a level and read the scenario and goal.'],['Write','Type your own prompt and watch the live score estimate.'],['Improve','Submit it, read the feedback, and retry to beat your best.']].map((x,i)=>`<div class="step2"><b>${i+1}</b><h3>${x[0]}</h3><p>${x[1]}</p></div>`).join('')}</div>
<div class="card cta"><div><h2>Ready to forge better prompts?</h2><p>Create a free account and start with Level 1.</p></div><button class="btn enter">Enter the Forge →</button></div></div>`}
function authView(m){const up=m==='up';return `<div class="authwrap"><div class="authside"><span class="logo">Meta<b>Forge</b></span><h2>Forge your prompt skills</h2><p>Practice real prompt tasks, get scored on the CLEAR framework, and watch your skills grow.</p><ul><li>Six levels from Remember to Create</li><li>Instant feedback from Forge Bot</li><li>Dashboard, badges and skill map</li></ul>${CORE}</div><div class="auth card"><h2>${up?'Create account':'Sign in'}</h2><p style="color:var(--mu)">${up?'Your Sparks, history and settings are saved to your account.':'Welcome back to the Forge.'}</p><form id="af" novalidate>${up?'<div class="nrow"><div>'+F('fn','First name','text','required minlength="2" autocomplete="given-name"')+'</div><div>'+F('ln','Last name','text','required minlength="2" autocomplete="family-name"')+'</div><div>'+F('mi','M.I.','text','maxlength="1" pattern="[A-Za-z]" autocomplete="off"')+'</div></div>'+F('un','Username','text','required pattern="[A-Za-z0-9_]{3,15}" autocomplete="username"'):''}${F('em',up?'Email':'Email or username',up?'email':'text','required autocomplete="username"')}<label for="pw">Password</label><div class="pwwrap"><input id="pw" type="password" required minlength="6" autocomplete="${up?'new-password':'current-password'}"><button type="button" class="eye" id="eye" aria-label="Show password" aria-pressed="false">${EYE}</button></div><div class="fe" id="e-pw" role="alert"></div>${up?F('pw2','Confirm password','password','required autocomplete="new-password"'):''}<div class="err" id="err"></div><button class="btn" id="go" type="submit" style="width:100%">${up?'Create account':'Sign in'}</button></form>${up?'':`<p class="sub"><a href="#forgot">Forgot password?</a></p><div class="demo"><small>Demo accounts, tap to fill:</small>${SEED.map(d=>`<button type="button" class="btn demob" data-e="${d.email}" data-p="${d.pw}">${d.name}</button>`).join('')}</div>`}<p style="text-align:center"><a href="#" id="sw">${up?'Have an account? Sign in':'New here? Create an account'}</a></p></div></div>`}
function home(){const u=user(),tp=TIPS[new Date().getDate()%TIPS.length];
  const ladder=LEVELS.map((l,i)=>{const d=u.done[i]&&u.done[i].total>=PASS,o=unlocked(i);return `<a class="rung ${d?'done':o?'open':''}" ${o?`href="#task-${i}"`:''} data-tip="${SKILL[i]}"><b>${i+1}</b>${l.n}<small>${d?'passed':o?'ready':'locked'}</small></a>`}).join('');
  return navbar('home')+`<div class="wrap"><div class="hero2"><div class="hcopy" data-sc><span class="tag">// WHAT IS PROMPT ENGINEERING?</span><h1>Learn to write prompts that work</h1><p>Prompt engineering is about crafting clear, logical, and adaptive instructions that guide AI systems to produce useful results. Start by reading the short overview below, then move into hands-on practice with real prompt tasks.</p><a class="btn" href="#levels">Start forging</a></div><div class="hvis">${CORE}<div class="fcard nx" data-sc>Next up<b>${nextIdx(u)<0?'All passed':'Level '+(nextIdx(u)+1)}</b><span>${nextIdx(u)<0?'Retry to beat your best':LEVELS[nextIdx(u)].n}</span></div><div class="fcard" data-sc>Welcome back<b>${esc(u.name)}</b><span>${u.sparks} Sparks · ${passedN(u)}/${LEVELS.length} levels</span></div></div></div>
<div class="duo r"><div class="card" data-sc><h3>How you learn here</h3><div class="steps" style="grid-template-columns:1fr;margin:0;gap:10px;flex:1">${[['Read','a task scenario and goal'],['Analyze','key requirements and organize ideas'],['Write','your own prompt in the box'],['Submit','get a score and learn how to improve']].map((x,i)=>`<div class="step2" style="padding:10px 12px 10px 56px"><b style="top:4px">${i+1}</b><h3 style="font-size:16px">${x[0]}</h3><p>${x[1]}</p></div>`).join('')}</div></div><div class="card" data-sc><h3>Tip of the moment</h3><p class="big" id="tiptxt">${tp}</p><button class="btn ghost" id="tipn">Another tip</button><div class="mini2"><span><b>${u.sparks}</b>Sparks</span><span><b>${passedN(u)}/${LEVELS.length}</b>Levels</span><span><b>${u.hist.length}</b>Attempts</span></div></div></div>
<div class="duo l"><div class="card" data-sc><h3>Bloom's ladder</h3><div class="ladder">${ladder}</div></div><div class="card" data-sc><h3>The CLEAR scoring framework</h3><p>Your prompt is evaluated across five dimensions: Concise, Logical, Explicit, Adaptive, and Reflective. Each dimension is scored 0-4, for a total of 20 points.</p>${clearBox()}</div></div>
<div class="duo r"><div class="card" data-sc><h3>Prompt task example</h3><p><b>Task:</b> ${esc(LEVELS[0].scn)} ${esc(LEVELS[0].ask)}</p><div class="row"><a class="btn" href="#levels" style="text-decoration:none;text-align:center">Go to Prompt Tasks</a><button class="btn ghost" id="cp" data-tip="Copy this task to your clipboard">Copy task</button></div></div><div class="card" data-sc><h3>Ask Forge Bot</h3><div class="chat" style="max-height:none"><div class="m bot">Stuck? Ask me for a hint, an example, or a review of your draft.</div><div class="m me">How does scoring work?</div></div><button class="btn" id="askbot">Open Forge Bot</button></div></div></div>`}
function levels(){const u=user(),p=passedN(u),nx=nextIdx(u);
  return navbar('levels')+`<div class="wrap"><div class="top" style="padding-bottom:0"><h1>Levels</h1><p>Six levels based on Bloom's Taxonomy. Score ${PASS}/20 or more to unlock the next one.</p></div>
<div class="banner card"><div><span class="tag">YOUR PROGRESS</span><h2>${p} of ${LEVELS.length} levels passed</h2><div class="bar big"><i style="width:${p/LEVELS.length*100}%"></i></div></div>${nx<0?'<span class="chip">All levels passed</span>':`<a class="btn" style="text-decoration:none" href="#task-${nx}">Continue: ${LEVELS[nx].n}</a>`}</div>
<div class="grid">${LEVELS.map((l,i)=>{const d=u.done[i],ok=unlocked(i);return `<div class="lv ${ok?'':'lock'} ${d&&d.total>=PASS?'done':''}" ${ok?'':`data-tip="Pass level ${i} with ${PASS}/20 to unlock"`}><span class="tag">LEVEL ${i+1}</span><h3>${l.n}</h3><small>${l.d}</small><small class="skill">Skill: ${SKILL[i].toLowerCase()}</small><small>${d?'Best: '+d.total+'/20':ok?'Not attempted yet':'Locked'}</small>${ok?`<a class="btn" style="text-decoration:none;text-align:center" href="#task-${i}">${d?'Try again':'Start'}</a>`:''}</div>`}).join('')}</div>
<div class="card"><h3>Your best scores</h3>${LEVELS.map((l,i)=>{const d=u.done[i];return `<div class="best"><span>${i+1}. ${l.n}</span><div class="bar"><i style="width:${d?d.total*5:0}%"></i></div><b>${d?d.total:'-'}/20</b></div>`}).join('')}</div></div>`}
function task(i){const l=LEVELS[i];if(!l||!unlocked(i)){location.hash='levels';return ''}const u=user(),d=u.done[i],n=u.hist.filter(x=>x.lv===i).length;
  return navbar('levels')+`<div class="wrap"><span class="tag">LEVEL ${i+1} - ${l.n.toUpperCase()}</span><h1 style="margin:6px 0 16px">${l.n} task</h1><div class="duo t"><div class="card"><p><b>Scenario:</b> ${esc(l.scn)}</p><p style="color:var(--mu)">${esc(l.ask)}</p><label for="pr">Your prompt</label><textarea id="pr" placeholder="Write your prompt here..."></textarea><div class="live" id="live"></div><div class="err" id="err"></div><button class="btn" id="sub">Submit for scoring</button></div>
<div class="side"><div class="card"><h3>Task details</h3><table class="kv"><tr><td>Level</td><td>${i+1} of ${LEVELS.length}</td></tr><tr><td>Skill</td><td>${SKILL[i]}</td></tr><tr><td>Pass mark</td><td>${PASS}/20</td></tr><tr><td>Your best</td><td>${d?d.total+'/20':'none yet'}</td></tr><tr><td>Attempts</td><td>${n}</td></tr></table></div>
<div class="card"><h3>Checklist</h3><div id="chk">${l.need.map((x,k)=>`<div class="ck" data-k="${k}"><i></i>${x[0]}</div>`).join('')}</div><small style="color:var(--mu)">Items tick as you write them.</small></div>
<div class="card"><h3>CLEAR reminder</h3><p style="font-size:13px;color:var(--mu);margin:0">Concise, Logical, Explicit, Adaptive, Reflective. Add a role, audience, tone and format, then ask the AI to explain its choices.</p></div></div></div></div>`}
function bloom(){const x=[['Remember','Recall facts and terms.'],['Understand','Explain ideas in your own words.'],['Apply','Use knowledge in a new situation.'],['Analyze','Break things into parts and compare.'],['Evaluate','Judge using standards and evidence.'],['Create','Combine ideas into something new.']];
  return navbar('bloom')+`<div class="wrap"><div class="top"><h1>Bloom's Taxonomy</h1><p>A model that sorts thinking skills from simple to complex. MetaForge uses it to order your prompt tasks, so each level asks for more advanced thinking.</p></div><div class="stairs">${x.map((a,i)=>`<div class="lv step" style="--h:${130+i*40}px"><b class="wm">${i+1}</b><span class="tag">LEVEL ${i+1}</span><h3>${a[0]}</h3><small>${a[1]}</small><small class="skill">In MetaForge: ${SKILL[i].toLowerCase()}.</small></div>`).join('')}</div>
<div class="duo r" style="margin-top:22px"><div class="card"><h3>Why Bloom's Taxonomy?</h3><p>Good learning moves step by step: first you remember, then you understand, apply, analyze, evaluate and finally create. Prompt writing follows the same path. A beginner names the parts of a prompt; an expert designs new ones from scratch.</p></div><div class="card"><h3>How it shapes your tasks</h3><p>Each MetaForge level asks for a harder kind of prompt. Pass a level with ${PASS}/20 and the next opens. Your dashboard shows which steps you have climbed.</p></div></div></div>`}
function about(){const all=Object.values(users).filter(x=>x.role!=='admin'),rows=all.sort((a,b)=>b.sparks-a.sparks).slice(0,8),ph=Array.from({length:Math.max(0,5-rows.length)},(_,k)=>`<tr class="ph"><td>${rows.length+k+1}</td><td>Open spot</td><td>-</td></tr>`).join('');
  return navbar('about')+`<div class="wrap"><div class="top"><h1>About MetaForge</h1><p>A gamified, independent learning website that builds students' AI prompt engineering skills and pre-AI literacy.</p></div>${fig('about.svg','Six rising steps for the six Bloom levels')}<div class="duo r"><div class="side"><div class="card"><h3>Our mission</h3><p>Help students understand AI by practicing the skill behind it: writing clear, logical and adaptive instructions. MetaForge makes that practice independent, instant and fun.</p></div><div class="card"><h3>How it works</h3><div class="steps" style="grid-template-columns:1fr;margin:0">${[['Read','a scenario and goal'],['Write','your own prompt'],['Improve','with CLEAR feedback']].map((x,i)=>`<div class="step2"><b>${i+1}</b><h3>${x[0]}</h3><p>${x[1]}</p></div>`).join('')}</div></div><div class="card"><h3>Our vision</h3><p>A generation of students who use AI thoughtfully, check its answers, and know how to ask for what they need.</p></div><div class="card"><h3>Our story</h3><p>MetaForge began as a school project to make prompt writing a skill that students can practice on their own, one level at a time.</p></div></div>
<div class="side"><div class="card"><h3>Leaderboard</h3><table><tr><th>#</th><th>Name</th><th>Sparks</th></tr>${rows.map((u,i)=>`<tr><td>${i+1}</td><td>${esc(u.name)}</td><td>${u.sparks}</td></tr>`).join('')}${ph}</table></div><div class="card"><h3>Forge stats</h3><div class="mini2"><span><b>${all.length}</b>Players</span><span><b>${all.reduce((a,x)=>a+x.sparks,0)}</b>Sparks</span><span><b>${all.reduce((a,x)=>a+(x.hist?x.hist.length:0),0)}</b>Attempts</span></div></div></div></div></div>`}
/* ---------- dashboard ---------- */
function stats(u){const h=u.hist;return{att:h.length,avg:h.length?h.reduce((a,x)=>a+x.total,0)/h.length:0,dim:DIMS.map((_,k)=>h.length?h.reduce((a,x)=>a+x.s[k],0)/h.length:0)}}
function radar(dim){const pt=(k,r)=>{const a=-Math.PI/2+k*2*Math.PI/5;return[Math.cos(a)*r,Math.sin(a)*r]};
  const ring=f=>DIMS.map((_,k)=>pt(k,90*f).map(n=>n.toFixed(1)).join(',')).join(' ');
  return `<svg class="radar" viewBox="-140 -125 280 250" role="img" aria-label="CLEAR skill map">${[.25,.5,.75,1].map(f=>`<polygon class="rg" points="${ring(f)}"/>`).join('')}${DIMS.map((d,k)=>{const e=pt(k,90),t=pt(k,108);return `<line x1="0" y1="0" x2="${e[0]}" y2="${e[1]}"/><text x="${t[0]}" y="${t[1]+4}" text-anchor="middle">${d[0]}</text>`}).join('')}<polygon class="rv" points="${dim.map((v,k)=>pt(k,90*v/4).map(n=>n.toFixed(1)).join(',')).join(' ')}"/>${dim.map((v,k)=>{const q=pt(k,90*v/4);return `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="6" data-tip="${DIMS[k]}: ${v.toFixed(1)} / 4 average"/>`}).join('')}</svg>`}

function dash(){const u=user(),t=stats(u),p=u.prefs,nx=nextIdx(u);
  const path=LEVELS.map((l,i)=>{const d=u.done[i]&&u.done[i].total>=PASS,o=unlocked(i);return o?`<a class="nd ${d?'done':'open'}" href="#task-${i}" data-tip="${l.n}${d?' - passed':' - ready'}">${i+1}</a>`:`<span class="nd" data-tip="${l.n} - locked">${i+1}</span>`}).join('');
  return navbar('dash')+`<div class="wrap"><div class="top" style="text-align:left;padding-bottom:0"><span class="tag">// DASHBOARD</span><h1>${esc(u.name)}'s forge</h1></div>
<div class="tiles">${[['Sparks',u.sparks],['Levels passed',passedN(u)],['Attempts',t.att],['Average score',+t.avg.toFixed(1)]].map(x=>`<div class="tile"><b class="cu" data-to="${x[1]}">0</b><small>${x[0]}</small></div>`).join('')}</div>
<div class="duo l"><div class="card" data-sc><h3>CLEAR skill map</h3>${radar(t.dim)}<small style="color:var(--mu)">${t.att?'Average per dimension. Point at a dot.':'Submit a prompt to draw your map.'}</small></div><div class="card" data-sc><h3>Level path</h3><div class="path">${path}</div><small style="color:var(--mu)">Orange is ready, green is passed, grey is locked.</small><div class="next">${nx<0?'<b>All six levels passed.</b><p>Retry any level to beat your best score.</p>':`<span class="tag">NEXT UP</span><b>Level ${nx+1}: ${LEVELS[nx].n}</b><p>${esc(LEVELS[nx].scn)}</p><a class="btn" style="text-decoration:none" href="#task-${nx}">Start level ${nx+1}</a>`}</div></div></div>
<div class="duo r"><div class="card" data-sc><h3>Badges <small style="color:var(--mu)">${BADGES.filter(b=>b[2](u)).length}/${BADGES.length} earned</small></h3><div class="badges">${BADGES.map(b=>{const on=b[2](u);return `<div class="bdg ${on?'on':''}" data-tip="${b[1]}"><i>${on?'★':'☆'}</i>${b[0]}</div>`}).join('')}</div></div>
<div class="card" data-sc><h3>Preferences</h3><div class="row" style="flex-wrap:wrap;align-items:center"><span>Accent</span>${[[0,'Forge'],[170,'Plasma'],[250,'Ultraviolet']].map(a=>`<button class="sw ${p.hue===a[0]?'on':''}" data-hue="${a[0]}" style="--h:${a[0]}">${a[1]}</button>`).join('')}</div><label class="tg"><input type="checkbox" id="pfx" ${p.fx?'checked':''}> Animated background</label><label class="tg"><input type="checkbox" id="pcur" ${p.cur?'checked':''}> Custom cursor (desktop)</label><small style="color:var(--mu)">Saved to your account automatically.</small></div></div>
<div class="card"><h3>Prompt history</h3><div class="filters"><input id="hq" placeholder="Search prompts or levels..." aria-label="Search history"><select id="hl" aria-label="Level"><option value="all">All levels</option>${LEVELS.map((l,i)=>`<option value="${i}">${l.n}</option>`).join('')}</select><select id="hr" aria-label="Result"><option value="all">Any result</option><option value="pass">Passed</option><option value="fail">Not yet</option></select><select id="hs" aria-label="Sort"><option value="new">Newest</option><option value="hi">Highest score</option><option value="lo">Lowest score</option></select></div><small id="hcount" style="color:var(--mu)"></small><div id="hlist"></div><button class="btn ghost" id="exp" style="margin-top:12px">Export CSV</button></div>
</div>`}
function adminPage(){const all=Object.entries(users).filter(([k,x])=>x.role!=='admin');
  return navbar('admin')+`<div class="wrap"><div class="top" style="text-align:left;padding-bottom:0"><span class="tag">// ADMIN PANEL</span><h1>Manage the Forge</h1></div>
<div class="tiles">${[['Unread inquiries',inbox.filter(m=>!m.read).length],['Players',all.length],['Total Sparks',all.reduce((n,[k,x])=>n+x.sparks,0)],['Attempts',all.reduce((n,[k,x])=>n+x.hist.length,0)],['Levels passed',all.reduce((n,[k,x])=>n+passedN(x),0)]].map(x=>`<div class="tile"><b class="cu" data-to="${x[1]}">0</b><small>${x[0]}</small></div>`).join('')}</div>
<div class="card"><h3>Inquiries from the Contact page</h3><div id="ibox">${inboxHtml()}</div></div>
<div class="card"><h3>Players</h3><div class="filters"><input id="aq" placeholder="Search name, username or email..." aria-label="Search players"></div><div style="overflow-x:auto"><table><thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Sparks</th><th>Passed</th><th>Attempts</th><th>Actions</th></tr></thead><tbody id="arows"></tbody></table></div><small style="color:var(--mu)">Bonus adds 10 Sparks. Reset clears a player's progress. Remove deletes the account.</small><br><button class="btn ghost" id="aexp" style="margin-top:12px">Export players CSV</button></div><div class="card"><h3>Admin account features</h3><ul><li>Totals for players, Sparks, attempts and levels passed.</li><li>A searchable player list with name, username, email, Sparks, levels passed and attempts.</li><li>A Bonus button that adds 10 Sparks, a Reset button that clears a player's progress, and a Remove button that deletes the account. Reset and Remove ask for confirmation first.</li><li>Export players CSV.</li><li>An inbox that receives every inquiry sent from the Contact page, with a notice when a new one arrives, mark read/unread, reply by email and delete.</li></ul></div></div>`}
function inboxHtml(){return inbox.length?inbox.map(m=>`<details class="hrow"><summary><b>${m.read?'':'NEW - '}${esc(m.topic)}</b><span class="pts">${esc(m.name)}</span><small>${new Date(m.at).toLocaleString()}</small></summary><p>${esc(m.msg)}</p><p><small>${esc(m.email)}</small></p><button class="btn ghost" data-i="${m.id}" data-a="iread">${m.read?'Mark unread':'Mark read'}</button> <a class="btn ghost" style="text-decoration:none" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: '+m.topic)}">Reply by email</a> <button class="btn ghost" data-i="${m.id}" data-a="idel">Delete</button></details>`).join(''):'<p style="color:var(--mu)">No inquiries yet. Messages sent from the Contact page appear here.</p>'}
function adminRows(){const q=($('#aq').value||'').toLowerCase();
  $('#arows').innerHTML=Object.entries(users).filter(([k,x])=>x.role!=='admin'&&(k+x.name+(x.un||'')).toLowerCase().includes(q)).map(([k,x])=>`<tr><td>${esc(x.name)}</td><td>${esc(x.un||'-')}</td><td>${esc(k)}</td><td>${x.sparks}</td><td>${passedN(x)}/${LEVELS.length}</td><td>${x.hist.length}</td><td><button class="btn ghost" data-a="bonus" data-k="${esc(k)}">Bonus</button> <button class="btn ghost" data-a="reset" data-k="${esc(k)}">Reset</button> <button class="btn ghost" data-a="del" data-k="${esc(k)}">Remove</button></td></tr>`).join('')||'<tr><td colspan="7">No players found.</td></tr>'}
function bindAdmin(){adminRows();DB.get('inbox',[]).then(b=>{inbox=b;$('#ibox').innerHTML=inboxHtml()});
  $('#ibox').onclick=async e=>{const b=e.target.closest('button[data-i]');if(!b)return;const i=inbox.findIndex(m=>String(m.id)===b.dataset.i);if(i<0)return;
    if(b.dataset.a==='iread')inbox[i].read=!inbox[i].read;else{if(!ask('Delete this inquiry?'))return;inbox.splice(i,1)}
    await DB.set('inbox',inbox);$('#ibox').innerHTML=inboxHtml();const l=document.querySelector('nav a[href="#admin"]');if(l)l.textContent='ADMIN'+badge()};$('#aq').oninput=adminRows;
  $('#arows').onclick=async e=>{const b=e.target.closest('[data-a]');if(!b)return;const k=b.dataset.k,x=users[k];if(!x)return;
    if(b.dataset.a==='bonus')x.sparks+=10;
    else if(b.dataset.a==='reset'){if(!ask('Reset all progress for '+x.name+'?'))return;x.sparks=0;x.done={};x.hist=[]}
    else{if(!ask('Remove '+x.name+'? This cannot be undone.'))return;delete users[k]}
    await save();paint()};
  $('#aexp').onclick=()=>stateBtn($('#aexp'),async()=>csv([['name','username','email','sparks','levels_passed','attempts'],...Object.entries(users).filter(([k,x])=>x.role!=='admin').map(([k,x])=>[x.name,x.un||'',k,x.sparks,passedN(x),x.hist.length])],'metaforge-players.csv'),'Exported')}
function histRows(){const u=user(),q=$('#hq').value.toLowerCase(),lv=$('#hl').value,rs=$('#hr').value,so=$('#hs').value;
  const h=u.hist.filter(x=>(!q||x.p.toLowerCase().includes(q)||LEVELS[x.lv].n.toLowerCase().includes(q))&&(lv==='all'||+lv===x.lv)&&(rs==='all'||(rs==='pass')===(x.total>=PASS)));
  h.sort(so==='new'?(a,b)=>b.at-a.at:so==='hi'?(a,b)=>b.total-a.total:(a,b)=>a.total-b.total);
  $('#hlist').innerHTML=h.length?h.map(x=>`<details class="hrow"><summary><b>L${x.lv+1} ${LEVELS[x.lv].n}</b><span class="pts ${x.total>=PASS?'ok':''}">${x.total}/20</span><small>${new Date(x.at).toLocaleDateString()}</small></summary><p>${esc(x.p)}</p></details>`).join(''):'<p style="color:var(--mu)">No attempts match. Submit a prompt in Levels or loosen the filters.</p>';
  $('#hcount').textContent=h.length+' of '+u.hist.length+' attempts'}

/* ---------- router + events ---------- */
let mode='in',showAuth=false;
function applyPrefs(){const p=me?user().prefs:{hue:0,fx:true,cur:false};document.documentElement.style.filter=p.hue?`hue-rotate(${p.hue}deg)`:'';document.body.classList.toggle('nofx',!p.fx);document.body.classList.toggle('cur',!!p.cur&&matchMedia('(pointer:fine)').matches)}
function paint(){
  const h=location.hash.slice(1)||'home',a=$('#app');cur=null;const B=$('#bot');if(B)B.hidden=!me;if(me&&!chat.length)welcome();openSheet(false);
  if(!me){const P={about,bloom,contact,forgot};if(h==='login'||h==='signup')mode=h==='signup'?'up':'in';
    a.innerHTML=(P[h]?P[h]():(h==='login'||h==='signup')?authView(mode):landing())+foot(0);semantic(a);bindOut();bindPub(h)}
  else{
    if(h.startsWith('task-')){const i=+h.slice(5);a.innerHTML=task(i)+foot(1);if(LEVELS[i]&&unlocked(i))bindTask(i)}
    else a.innerHTML=({home,levels,about,bloom,dash,contact:()=>user().role==='admin'?home():contact(),admin:()=>user().role==='admin'?adminPage():home()}[h]||home)()+foot(1);
    semantic(a);bindOut();bindPub(h);if(h==='dash')bindDash();if(h==='admin'&&user().role==='admin')bindAdmin();
    const c=$('#cp');if(c)c.onclick=()=>stateBtn(c,async()=>{const t=LEVELS[0].scn+' '+LEVELS[0].ask;try{await navigator.clipboard.writeText(t)}catch(e){const x=document.createElement('textarea');x.value=t;document.body.append(x);x.select();document.execCommand('copy');x.remove()}},'Copied');
    const tn=$('#tipn');if(tn){let k=new Date().getDate();tn.onclick=()=>{k++;$('#tiptxt').textContent=TIPS[k%TIPS.length]}}const ab=$('#askbot');if(ab)ab.onclick=()=>openBot(true);document.querySelectorAll('.cu').forEach(countUp);window.scrollTo(0,0)}
  applyPrefs();onScroll()}
function semantic(a){const m=document.createElement('main'),hd=document.createElement('header'),f=a.querySelector('footer');
  [...a.children].forEach(c=>{if(c.matches('nav,.tabs'))hd.append(c);else if(c!==f)m.append(c)});a.prepend(hd);a.insertBefore(m,f)}
function signOut(){me=null;showAuth=false;chat=[];DB.set('session',null);location.hash='';paint()}
function bindOut(){
  const o=$('#out');if(o)o.onclick=()=>{confirmOut()};
  const m=$('#more');if(m)m.onclick=e=>{e.preventDefault();$('#who2').innerHTML='Signed in as<br>'+esc(me);$('#admlink').style.display=user().role==='admin'?'block':'none';$('#clink').style.display=user().role==='admin'?'none':'block';openSheet(true)};
  document.querySelectorAll('.enter').forEach(b=>b.onclick=()=>{location.hash='login'});
  const ey=$('#eye');if(ey)ey.onclick=()=>{const f=$('#pw'),show=f.type==='password';f.type=show?'text':'password';ey.innerHTML=show?EYEOFF:EYE;ey.classList.toggle('on',show);ey.setAttribute('aria-pressed',show);ey.setAttribute('aria-label',show?'Hide password':'Show password');f.focus()};
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{$('#em').value=b.dataset.e;$('#pw').value=b.dataset.p});
  const sw=$('#sw');if(sw)sw.onclick=ev=>{ev.preventDefault();location.hash=mode==='in'?'signup':'login'};
  const g=$('#go');if(g){$('#af').onsubmit=e=>{e.preventDefault();g.click()};
    g.onclick=async()=>{let em;
      const ok=await stateBtn(g,async()=>{const v=i=>$('#'+i)?$('#'+i).value.trim():'',pw=$('#pw').value;
        document.querySelectorAll('.fe').forEach(x=>x.textContent='');
        const bad=(i,m)=>{$('#e-'+i).textContent=m;throw new Error(m)};
        if(mode==='up'){
          if(v('fn').length<2)bad('fn','Enter your first name.');if(v('ln').length<2)bad('ln','Enter your last name.');if(v('mi')&&!/^[a-z]$/i.test(v('mi')))bad('mi','One letter only.');
          if(!/^[a-z0-9_]{3,15}$/i.test(v('un')))bad('un','Username: 3-15 letters, numbers or underscore.');
          em=v('em').toLowerCase();if(!/^\S+@\S+\.\S+$/.test(em))bad('em','Enter a valid email address.');
          if(pw.length<6)bad('pw','Password needs at least 6 characters.');
          if(pw!==$('#pw2').value)bad('pw2','Passwords do not match.');
          if(users[em])bad('em','That email already has an account. Sign in instead.');
          if(Object.values(users).some(x=>x.un===v('un').toLowerCase()))bad('un','That username is taken.');
          users[em]=normalize({name:v('fn')+' '+(v('mi')?v('mi').toUpperCase()+'. ':'')+v('ln'),un:v('un').toLowerCase(),hp:await hash(pw),sparks:0,done:{},role:'student'});await save()
        }else{const id=v('em').toLowerCase();if(!id)bad('em','Enter your email or username.');if(!pw)bad('pw','Enter your password.');
          em=id.includes('@')?id:Object.keys(users).find(k=>users[k].un===id);
          if(!em||!users[em]||users[em].hp!==await hash(pw))throw new Error('Email/username or password is incorrect.')}
      },mode==='in'?'Signed in':'Account created');
      if(ok){await sleep(450);me=em;await DB.set('session',em);location.hash='home';inbox=await DB.get('inbox',[]);paint();if(users[em].role==='admin'){const n=inbox.filter(m=>!m.read).length;if(n)toast('You have '+n+' unread inquir'+(n>1?'ies':'y')+' in the Admin inbox.')}}}}
}
function bindDash(){const u=user();
  ['hq','hl','hr','hs'].forEach(id=>$('#'+id).oninput=histRows);histRows();
  $('#exp').onclick=()=>stateBtn($('#exp'),async()=>csv([['level','score','C','L','E','A','R','date','prompt'],...u.hist.map(x=>[LEVELS[x.lv].n,x.total,...x.s,new Date(x.at).toISOString(),x.p])],'metaforge-history.csv'),'Exported');
  document.querySelectorAll('.sw').forEach(b=>b.onclick=async()=>{u.prefs.hue=+b.dataset.hue;await save();applyPrefs();document.querySelectorAll('.sw').forEach(x=>x.classList.toggle('on',x===b))});
  $('#pfx').onchange=async e=>{u.prefs.fx=e.target.checked;await save();applyPrefs()};
  $('#pcur').onchange=async e=>{u.prefs.cur=e.target.checked;await save();applyPrefs()};
}
function liveEst(l){const v=$('#pr').value,el=$('#live'),n=words(v).length,tl=v.toLowerCase();
  l.need.forEach((x,k)=>{const c=document.querySelector('#chk .ck[data-k="'+k+'"]');if(c)c.classList.toggle('on',n>=3&&x[1].test(tl))});
  if(n<3){el.innerHTML='<small>A live score estimate appears as you type.</small>';return}
  const r=score(v,l);el.innerHTML=`<div class="ltop"><span>Live estimate · ${n} words</span><b>${r.total}/20</b></div><div class="mini">${r.s.map((x,k)=>`<div data-tip="${DIMS[k]}: ${x}/4"><span><i style="height:${x*25}%"></i></span><small>${DIMS[k][0]}</small></div>`).join('')}</div>`}
function bindTask(i){
  const l=LEVELS[i];cur=i;last=null;liveEst(l);$('#pr').oninput=()=>liveEst(l);
  $('#sub').onclick=async()=>{if(busy)return;let r,gain,pass;
    const ok=await stateBtn($('#sub'),async()=>{
      const p=$('#pr').value.trim();if(words(p).length<3)throw new Error('Write a longer prompt before submitting.');
      $('#err').textContent='';r=score(p,l);last=r;const u=user(),prev=u.done[i]?u.done[i].total:0;gain=Math.max(0,r.total-prev);pass=r.total>=PASS;
      if(r.total>prev)u.done[i]={total:r.total,prompt:p};u.sparks+=gain;u.hist.push({lv:i,total:r.total,s:r.s,at:Date.now(),p});if(u.hist.length>200)u.hist.shift();
      await save();chat.push({b:0,t:p});
      if(pass&&CONFIG.webhook)fetch(CONFIG.webhook,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:me,level:l.n,score:r.total,at:new Date().toISOString()}),keepalive:true}).catch(()=>{})},pass===undefined?'Scored':'Scored');
    if(!ok)return;busy=true;setSparks(user().sparks);openBot(true);draw();
    const bars=r.s.map((v,k)=>`<div style="margin-top:8px">${DIMS[k]} ${v}/4</div><div class="bar"><i style="width:${v*25}%"></i></div>`).join('');
    const more=pass&&i<LEVELS.length-1;
    await botSay(`Score: **${r.total}/20** - ${pass?'Level passed!':'not yet, you need '+PASS+'.'}${gain?` +${gain} Sparks.`:''}\n\n${r.fb.join('\n')}`,{bars,chips:more?null:['Give me a hint','How can I improve?','Show me an example']});
    if(more)await botSay(`Level ${i+2} (${LEVELS[i+1].n}) is unlocked. Open Levels to continue, or ask me anything first.`,{chips:['How am I doing?','Show me an example']});
    busy=false};
}

/* ---------- motion, touch and cursor effects ---------- */
let tk=0;
function onScroll(){if(tk)return;tk=requestAnimationFrame(()=>{tk=0;const de=document.documentElement,max=de.scrollHeight-innerHeight,sp=max>0?scrollY/max:0;
  de.style.setProperty('--sy',scrollY);de.style.setProperty('--sp',sp.toFixed(3));const pg=$('#prog');if(pg)pg.style.transform=`scaleX(${sp})`;
  document.querySelectorAll('[data-sc]').forEach(el=>{const r=el.getBoundingClientRect(),p=Math.max(-1,Math.min(1,(r.top+r.height/2-innerHeight/2)/innerHeight));el.style.setProperty('--p',p.toFixed(3));el.style.setProperty('--a',Math.abs(p).toFixed(3))})})}
function openSheet(v){const s=$('#sheet');if(!s)return;s.hidden=!v;$('#scrim').hidden=!v}
function dragClose(h,el,close){let y0=0,dy=0,on=false;
  h.addEventListener('touchstart',e=>{y0=e.touches[0].clientY;on=true;el.style.transition='none'},{passive:true});
  h.addEventListener('touchmove',e=>{if(!on)return;dy=Math.max(0,e.touches[0].clientY-y0);el.style.transform=`translateY(${dy}px)`},{passive:true});
  h.addEventListener('touchend',()=>{on=false;el.style.transition='';el.style.transform='';if(dy>90)close();dy=0})}
function fxInit(){
  const fine=matchMedia('(pointer:fine)').matches,B=document.body;
  B.insertAdjacentHTML('beforeend','<div id="prog"></div><div id="tip" role="tooltip"></div><div id="cd"></div><div id="cr"></div><div id="scrim" hidden></div><div id="sheet" hidden><div class="grab" id="grab"></div><p id="who2" class="who"></p><a href="#about">About</a><a href="#bloom">Bloom\'s Taxonomy</a><a href="#dash">Preferences</a><button class="btn ghost" id="out2">Sign out</button></div>');
  $('#scrim').onclick=()=>openSheet(false);$('#out2').onclick=()=>{confirmOut()};dragClose($('#grab'),$('#sheet'),()=>openSheet(false));dragClose($('#panel .ph'),$('#panel'),()=>openBot(false));
  const tip=$('#tip');let mag=null,tilt=null;
  document.addEventListener('pointerover',e=>{const t=e.target.closest('[data-tip]');if(t){tip.textContent=t.dataset.tip;tip.style.left=Math.max(8,Math.min(e.clientX+14,innerWidth-250))+'px';tip.style.top=(e.clientY+20)+'px';tip.classList.add('on')}else tip.classList.remove('on')});
  addEventListener('pointermove',e=>{B.classList.add('moved');
    if(tip.classList.contains('on')){tip.style.left=Math.max(8,Math.min(e.clientX+14,innerWidth-tip.offsetWidth-8))+'px';tip.style.top=(e.clientY+20)+'px'}
    if(!fine||still)return;
    $('#cd').style.transform=`translate(${e.clientX}px,${e.clientY}px)`;cx=e.clientX;cy=e.clientY;
    $('#cr').className=e.target.closest('a,button,.lv,summary,select,label,[data-tip]')?'hot':e.target.closest('input,textarea')?'txt':'';
    const m=e.target.closest('.btn,.pill,.sg,.sw');
    if(mag&&mag!==m){mag.style.removeProperty('--mx');mag.style.removeProperty('--my')}mag=m;
    if(m){const r=m.getBoundingClientRect();m.style.setProperty('--mx',((e.clientX-r.left-r.width/2)*.2)+'px');m.style.setProperty('--my',((e.clientY-r.top-r.height/2)*.3)+'px')}
    const t=e.target.closest('.lv:not(.lock),.shot,.fcard');
    if(tilt&&tilt!==t){tilt.style.removeProperty('--rx');tilt.style.removeProperty('--ry')}tilt=t;
    if(t){const r=t.getBoundingClientRect();t.style.setProperty('--ry',(((e.clientX-r.left)/r.width-.5)*12)+'deg');t.style.setProperty('--rx',(-((e.clientY-r.top)/r.height-.5)*12)+'deg')}});
  let cx=0,cy=0,rx=0,ry=0;if(fine&&!still)(function f(){rx+=(cx-rx)*.18;ry+=(cy-ry)*.18;$('#cr').style.transform=`translate(${rx}px,${ry}px)`;requestAnimationFrame(f)})();
  let tx=0,ty=0,tt=0;
  document.addEventListener('touchstart',e=>{const t=e.touches[0];tx=t.clientX;ty=t.clientY;tt=Date.now()},{passive:true});
  document.addEventListener('touchend',e=>{if(!me||e.target.closest('#panel,#sheet,textarea,input,select,table,.chat'))return;const t=e.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;
    if(Math.abs(dx)>90&&Math.abs(dy)<50&&Date.now()-tt<600){const ids=TABS.map(x=>x[0]),k=ids.indexOf(location.hash.slice(1)||'home'),n=k+(dx<0?1:-1);if(k>=0&&ids[n])location.hash=ids[n]}},{passive:true});
  addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',onScroll)}
window.addEventListener('hashchange',paint);
(async()=>{buildBot();fxInit();users=await DB.get('users',{});inbox=await DB.get('inbox',[]);Object.values(users).forEach(normalize);await seedUsers();const s=await DB.get('session',null);if(s&&users[s])me=s;paint()})();

/* ============ LIVE PARTICLE NETWORK BACKGROUND ============ */
(function(){
  const c=document.getElementById('bg'),x=c.getContext('2d'),m={x:-999,y:-999};
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W,H,P=[];
  function size(){
    const d=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;
    c.width=W*d;c.height=H*d;c.style.width=W+'px';c.style.height=H+'px';x.setTransform(d,0,0,d,0,0);
    P=Array.from({length:Math.min(120,Math.floor(W*H/13000))},()=>({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.55,vy:(Math.random()-.5)*.55,r:Math.random()*1.7+.6,h:Math.random()<.2}));
  }
  function frame(){
    x.clearRect(0,0,W,H);
    for(const p of P){
      p.x+=p.vx;p.y+=p.vy;
      if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;
      const dx=p.x-m.x,dy=p.y-m.y,d=Math.hypot(dx,dy);
      if(d<130&&d>0){p.x+=dx/d*1.4;p.y+=dy/d*1.4}
    }
    for(let i=0;i<P.length;i++){
      const a=P[i];
      for(let j=i+1;j<P.length;j++){
        const b=P[j],d=Math.hypot(a.x-b.x,a.y-b.y);
        if(d<125){x.strokeStyle='rgba(242,106,20,'+(.32*(1-d/125))+')';x.lineWidth=1;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}
      }
      const dm=Math.hypot(a.x-m.x,a.y-m.y);
      if(dm<180){x.strokeStyle='rgba(255,179,71,'+(.6*(1-dm/180))+')';x.beginPath();x.moveTo(a.x,a.y);x.lineTo(m.x,m.y);x.stroke()}
      x.fillStyle=a.h?'#ffd08a':'#f26a14';x.shadowColor='#f26a14';x.shadowBlur=a.h?14:6;
      x.beginPath();x.arc(a.x,a.y,a.h?a.r+.8:a.r,0,6.283);x.fill();x.shadowBlur=0;
    }
    if(!still)requestAnimationFrame(frame);
  }
  addEventListener('resize',()=>{size();if(still)frame()});
  addEventListener('pointermove',e=>{m.x=e.clientX;m.y=e.clientY});
  addEventListener('pointerleave',()=>{m.x=m.y=-999});
  size();frame();
})();

/* ============ DATE/TIME + ONLOAD WELCOME ============ */
function tick(){const e=document.getElementById('clk');if(e)e.textContent=new Date().toLocaleString([],{weekday:'long',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})}
setInterval(tick,1000);
window.addEventListener('load',()=>{const h=new Date().getHours();setTimeout(()=>{tick();toast((h<12?'Good morning':h<18?'Good afternoon':'Good evening')+'! Welcome to MetaForge'+(me?', '+first():'')+'.')},600)});

addEventListener('storage',async e=>{if(e.key==='mf:inbox'){inbox=await DB.get('inbox',[]);if(me&&user().role==='admin'){toast('New inquiry received from the Contact page.');if(location.hash==='#admin')paint()}}});
