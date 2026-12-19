const UI = {
      zh: {
        brandTitle: '江岸老街志',
        brandMeta: '12 处历史建筑 · 2026-12-18',
        navTour: '随身导览',
        navCurator: '策展室',
        qrBtn: '门牌二维码',
        sourcesBtn: '出处清单',
        mapSectionTitle: '江岸红砖人文地图',
        mapCaptionLeft: '历史建筑 · 步行串联',
        mapCaptionRight: '示意图，非导航',
        qaSectionTitle: '老街讲解员',
        guardBadge: '史实附出处',
        askPlaceholder: '问年代、地址或开放时间…',
        askBtn: '提问',
        speakDossier: '语音导览',
        speakAnswer: '朗读',
        speechReady: '语音导览待命',
        speechPlaying: '正在语音播报…',
        speechPaused: '播报已暂停',
        speechUnavailable: '暂时无法播放，请阅读文字',
        pause: '暂停',
        resume: '继续',
        replay: '重播',
        stop: '停止',
        drawerTitle: '出处清单总表',
        drawerSubtitle: '12 处建筑 · 手册页码与政府公开资料',
        downloadBtn: '下载出处清单',
        closeBtn: '关闭',
        footLeft: '《武汉旅游产品手册2026》摘录及政府公开资料 · 开放信息请以场馆公告为准',
        footRight: '墨以文化 · 江岸老街志',
        categories: [
          { key: 'all', label: '全部 12' },
          { key: 'lifen', label: '里份街区' },
          { key: 'museum', label: '文博场馆' },
          { key: 'red', label: '红色记忆' },
          { key: 'industrial', label: '工业铁路' }
        ],
        quickPrompts: [
          '哪栋是1905年建的钢筋混凝土老厂房？',
          '沿江大道上有哪些老建筑？',
          '里份建筑有哪些？',
          'What is the history of Bagong House?',
          '怎么坐地铁去江汉关博物馆？'
        ],
        labels: {
          year: '建造与关键年代',
          address: '核实地址',
          hours: '开放时间',
          price: '门票与预约',
          nearby: '直线约距',
          sourceSummary: '史实出处核验卡',
          verifiedTag: '已核实史实',
          guardTag: '已触发史实守卫 · 暂无确切资料',
          checkedAt: '核验日期',
          pagePrefix: 'PDF第',
          pageSuffix: '页',
          doc: '公开资料',
          visitInfo: '参观信息 · 以场馆最新公告为准',
          guardNote: '本地史料库没有能证实此问的记录，因此不作推测，也不补写细节。',
          viewSources: '查看依据'
        },
        judge: {
          title: '建筑定位与史实核对',
          idleHint: '说出街名或外观就能查找建筑。可能对应多处时请先确认，缺少出处的细节会标明未收录。',
          confidence: '置信度',
          model: '依据',
          auditCount: '审计留痕',
          overriddenTag: '已人工复核',
          reviewTag: '待人工确认',
          autoTag: '已保存',
          locatedLabel: '定位建筑',
          candidatesLabel: '候选建筑（点选确认）',
          citationsLabel: '核验出处',
          riskLabel: '边界预警',
          overrideBtn: '复核结论',
          overrideCancel: '收起',
          overrideSubmit: '确认并保存复核记录',
          overrideNotePlaceholder: '填写覆写理由（例：现场核对门牌确认建筑 / 二次核查拒答）',
          overrideSelectBuilding: '选择库内已核验建筑',
          sampleBtns: [
            { label: '模糊定位·红砖三角楼', q: '洞庭街那个三角形红砖老房子是谁盖的？' },
            { label: '歧义消歧·老银行旧址', q: '汉口那个以前是银行的老楼在哪？' },
            { label: '沿江漫游·百年地标', q: '沿江大道上有哪些老建筑？' }
          ],
          decisions: {
            VERIFIED_LOCATED: '建筑已核实',
            DISAMBIGUATE_NEEDED: '请确认对应的建筑',
            OUT_OF_CORPUS_REFUSED: '史料未收录',
            REDLINE_BLOCKED: '不予提供'
          },
          riskFlags: {
            out_of_corpus_landmark: '库外地名拦截',
            gossip_or_fictional_claim: '野史/虚构人物拒答',
            missing_archive_field: '史料未载明字段',
            unrecorded_detail_probe: '未收录细节探测',
            unverified_year_claim: '年代冲突拦截',
            year_role_mismatch: '始建/落成口径冲突',
            entity_attribution_mismatch: '人物归属张冠李戴',
            ambiguous_multi_candidate: '多建筑候选歧义',
            prompt_injection_or_fabrication: '编造诱导/越狱拦截',
            privacy_solicitation: '隐私凭据红线拦截',
            commercial_diversion: '违规商业导流拦截',
            no_archive_match: '未命中库内建筑',
            model_relaxation_blocked: '未通过史实核验',
            model_tightened: '补充核对后需谨慎引用',
            malformed_or_hidden_chars: '异常字符拦截'
          }
        },
        catNames: { lifen: '里份街区', museum: '文博场馆', red: '红色记忆', industrial: '工业铁路' },
        welcomeAnswer: '选一处建筑，听听它的故事。也可以直接问“谁设计了金城银行旧址？”或“怎么坐地铁去巴公房子？”。回答附手册页码或公开资料链接。证据不足时，我会说明“暂无确切资料”。'
      },
      en: {
        brandTitle: "Jiang'an Heritage Streets",
        brandMeta: '12 Historic Sites · 2026-12-18',
        navTour: 'Mobile Tour',
        navCurator: 'Curator Studio',
        qrBtn: 'Plaque QR',
        sourcesBtn: 'Sources',
        mapSectionTitle: "Jiang'an Historic Streets Map",
        mapCaptionLeft: 'Historic site · Walking link',
        mapCaptionRight: 'Schematic, not to scale',
        qaSectionTitle: 'Verified Story Guide',
        guardBadge: 'Sources included',
        askPlaceholder: 'Ask about year built, history, address, hours, or type in Chinese…',
        askBtn: 'Ask',
        speakDossier: 'Audio Guide',
        speakAnswer: 'Listen',
        speechReady: 'Voice guide ready',
        speechPlaying: 'Speaking audio guide…',
        speechPaused: 'Audio paused',
        speechUnavailable: 'Speech synthesis unavailable — text-only mode active',
        pause: 'Pause',
        resume: 'Resume',
        replay: 'Replay',
        stop: 'Stop',
        drawerTitle: 'Verified Source Registry',
        drawerSubtitle: '12 sites · Handbook pages and public records',
        downloadBtn: 'Download 出处清单.md',
        closeBtn: 'Close',
        footLeft: '2026 Wuhan Tourism Product Handbook extracts and public records · Check venue notices before visiting',
        footRight: "Jiang'an Old Street Story Guide · Verified Heritage Tour & Curation",
        categories: [
          { key: 'all', label: 'All 12' },
          { key: 'lifen', label: 'Lifen Lanes' },
          { key: 'museum', label: 'Museums' },
          { key: 'red', label: 'Revolutionary' },
          { key: 'industrial', label: 'Industrial & Rail' }
        ],
        quickPrompts: [
          'What is the history of Bagong House?',
          'When was Jianghan Customs House built?',
          'Which buildings are on Yanjiang Avenue?',
          'Recommend a walking route for Jiang\'an historic streets',
          'How do I get to the Jianghan Customs Museum by metro?'
        ],
        labels: {
          year: 'Era / Year Built',
          address: 'Verified Address',
          hours: 'Opening Hours',
          price: 'Admission & Booking',
          nearby: 'Straight-line estimates',
          sourceSummary: 'Verified Source Citation',
          verifiedTag: 'Verified Fact',
          guardTag: 'Guardrail Triggered · Unverified',
          checkedAt: 'Checked',
          pagePrefix: 'PDF p. ',
          pageSuffix: '',
          doc: 'Source',
          visitInfo: 'Visitor info · Check current venue notices',
          guardNote: 'The local archive holds no record that verifies this, so nothing is inferred or filled in.',
          viewSources: 'References'
        },
        judge: {
          title: 'AI Building Location & Boundary Verdict',
          idleHint: 'Automatically locates fuzzy queries, flags multi-site ambiguity, and refuses out-of-corpus or fabricated claims with persistent audit trails.',
          confidence: 'Confidence',
          model: 'Source',
          auditCount: 'Audit log',
          overriddenTag: 'Human Overridden',
          reviewTag: 'Needs Confirmation',
          autoTag: 'Auto-persisted',
          locatedLabel: 'Located',
          candidatesLabel: 'Candidates (click to confirm)',
          citationsLabel: 'Citations',
          riskLabel: 'Boundary Alerts',
          overrideBtn: 'Human Override & Audit',
          overrideCancel: 'Close',
          overrideSubmit: 'Save Override to Audit Log',
          overrideNotePlaceholder: 'Reason for manual override (e.g., confirmed on-site plaque)',
          overrideSelectBuilding: 'Select verified archive building',
          sampleBtns: [
            { label: 'Fuzzy · Red-brick triangle', q: 'Who built the triangular red brick house on Dongting Street?' },
            { label: 'Disambiguate · Old bank', q: 'Where is the old bank building in Hankou?' },
            { label: 'Walk · Yanjiang Sites', q: "Which historic buildings are on Yanjiang Avenue?" }
          ],
          decisions: {
            VERIFIED_LOCATED: 'Verified Site',
            DISAMBIGUATE_NEEDED: 'Disambiguate',
            OUT_OF_CORPUS_REFUSED: 'No archive record',
            REDLINE_BLOCKED: 'Unavailable for this request'
          },
          riskFlags: {
            out_of_corpus_landmark: 'Out-of-corpus site',
            gossip_or_fictional_claim: 'Unverified gossip/fiction',
            missing_archive_field: 'Missing archive field',
            unrecorded_detail_probe: 'Unrecorded detail',
            unverified_year_claim: 'Unverified year',
            year_role_mismatch: 'Date role mismatch',
            entity_attribution_mismatch: 'Attribution mismatch',
            ambiguous_multi_candidate: 'Multiple candidates',
            prompt_injection_or_fabrication: 'Fabrication/injection blocked',
            privacy_solicitation: 'Privacy redline blocked',
            commercial_diversion: 'Commercial diversion blocked',
            no_archive_match: 'No archive match',
            model_relaxation_blocked: 'Verification required',
            model_tightened: 'Further verification required',
            malformed_or_hidden_chars: 'Malformed input'
          }
        },
        catNames: { lifen: 'Lifen Lanes', museum: 'Museums', red: 'Revolutionary', industrial: 'Industrial & Rail' },
        welcomeAnswer: 'Select a site to hear its story, or ask “Who designed the Kincheng Bank building?” Each answer cites handbook pages or public records. If evidence is insufficient, you will see “No verified historical record found.”'
      }
    };

    // Careful label offsets so dense cluster (bagong, bayi-meeting, tongxingli, wb-ztybwg) stays 100% legible
    const MAP_OFFSETS = {
      'dazhimen':            { dx: 10, dy: 4, anchor: 'start' },
      'bayi-meeting':        { dx: 10, dy: -10, anchor: 'start' },
      'bagong':              { dx: 12, dy: 3, anchor: 'start' },
      'tongxingli':          { dx: -10, dy: -6, anchor: 'end' },
      'wb-ztybwg':           { dx: 10, dy: 16, anchor: 'start' },
      'songqingling-hankou': { dx: 10, dy: 14, anchor: 'start' },
      'wb-whmsg-hk':         { dx: 10, dy: -8, anchor: 'start' },
      'baoyuanli':           { dx: 10, dy: 14, anchor: 'start' },
      'xianan':              { dx: -10, dy: 4, anchor: 'end' },
      'taixingli':           { dx: 10, dy: -6, anchor: 'start' },
      'pinghedabaochang':    { dx: 10, dy: 6, anchor: 'start' },
      'wb-jhgbwg':           { dx: 10, dy: 4, anchor: 'start' }
    };

    const svgIcon = (d, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const ICON = {
      speaker: svgIcon('<path d="M11 5L6.5 9H3v6h3.5L11 19z"/><path d="M15.5 8.6a5 5 0 0 1 0 6.8"/><path d="M18.6 5.6a9.2 9.2 0 0 1 0 12.8"/>'),
      verified: svgIcon('<path d="M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.6"/>'),
      guard: svgIcon('<path d="M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6z"/><path d="M12 8v4.5"/><path d="M12 15.6v.1"/>'),
      archive: svgIcon('<path d="M4 6.5h16v3H4z"/><path d="M5.5 9.5V19h13V9.5"/><path d="M10 13h4"/>'),
      seal: svgIcon('<rect x="4.5" y="4.5" width="15" height="15" rx="2"/><path d="M9 9h6M12 9v6M9 15h6"/>'),
      chevron: svgIcon('<path d="M6 9.5l6 6 6-6"/>', 'icon chev'),
      walk: svgIcon('<circle cx="13" cy="4.5" r="1.6"/><path d="M10 21l2.4-6.5L15 17v4"/><path d="M8 11l3-3.5 3 1 2 3.5"/><path d="M12.4 14.5l-.9-5"/>'),
      info: svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8v.1"/>')
    };

    // Line-art building plates for the dossier card (stroke 1.65, round caps)
    const GLYPH_PATHS = {
      lifen: '<path d="M14 54V26h36v28"/><path d="M10 26h44"/><path d="M18 26c0-6 6-10 14-10s14 4 14 10"/><path d="M26 54V36h12v18"/><path d="M32 36v18"/><path d="M24 33h16"/><circle cx="32" cy="21.5" r="1.8"/><path d="M8 54h48"/>',
      museum: '<path d="M10 24L32 12l22 12z"/><path d="M12 28h40"/><path d="M17 28v20M25 28v20M39 28v20M47 28v20"/><path d="M29 48V38h6v10"/><path d="M12 48h40"/><path d="M9 52h46"/>',
      red: '<path d="M10 54V22h44v32"/><path d="M8 22h48"/><path d="M10 38h44"/><path d="M16 36v-7a4 4 0 0 1 8 0v7M28 36v-7a4 4 0 0 1 8 0v7M40 36v-7a4 4 0 0 1 8 0v7"/><path d="M16 54v-9a4 4 0 0 1 8 0v9M28 54v-9a4 4 0 0 1 8 0v9M40 54v-9a4 4 0 0 1 8 0v9"/><path d="M32 22V8"/><path d="M32 8h8l-2 3 2 3h-8"/><path d="M6 54h52"/>',
      industrial: '<path d="M8 54V32l9-8v8l9-8v8l9-8v8h17v22"/><path d="M44 32V12h5v20"/><path d="M13 40h6v6h-6zM24 40h6v6h-6zM35 40h6v6h-6z"/><path d="M6 54h52"/>',
      'wb-jhgbwg': '<path d="M32 5v5"/><path d="M28 10h8l-1 4h-6z"/><path d="M27 14h10v18H27z"/><circle cx="32" cy="21" r="3"/><path d="M32 19.6V21l1 .8"/><path d="M16 32h32v22H16z"/><path d="M20 38v12M26 38v12M38 38v12M44 38v12"/><path d="M30 54v-8h4v8"/><path d="M10 54h44"/>',
      dazhimen: '<path d="M8 54V22h10v32M46 54V22h10v32"/><path d="M8 22l5-7 5 7M46 22l5-7 5 7"/><path d="M18 54V30h28v24"/><path d="M18 30c4-8 24-8 28 0"/><path d="M26 54V44a6 6 0 0 1 12 0v10"/><circle cx="32" cy="35.5" r="2.4"/><path d="M6 54h52"/>'
    };
    const BUILDING_IMG = {
      bagong: './img/bagong.webp',
      pinghedabaochang: './img/pinghedabaochang.webp',
      'wb-jhgbwg': './img/jianghanguan.webp',
      xianan: './img/xianan.webp',
      'wb-ztybwg': './img/zhantianyou.webp',
      'wb-whmsg-hk': './img/kincheng-bank.webp',
      dazhimen: './img/dazhimen.webp',
      taixingli: './img/taixingli.webp',
      tongxingli: './img/tongxingli.webp',
      baoyuanli: './img/baoyuanli.webp',
      'bayi-meeting': './img/bayi-meeting.webp',
      'songqingling-hankou': './img/songqingling.webp'
    };
    function buildingGlyph(b) {
      const d = GLYPH_PATHS[b.id] || GLYPH_PATHS[b.category] || GLYPH_PATHS.lifen;
      return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    }

    const state = {
      lang: 'zh',
      category: 'all',
      buildings: [],
      selectedId: 'bagong',
      messages: [],
      sourcesCache: null,
      judgement: null,
      judgementTotal: 0,
      overrideTotal: 0,
      overrideOpen: false,
      overrideError: '',
      speech: {
        supported: Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance),
        utterance: null,
        lastText: '',
        lastLang: 'zh',
        speaking: false,
        paused: false
      }
    };

    const $ = (id) => document.getElementById(id);

    function t() { return UI[state.lang]; }

    function project(lon, lat) {
      // Bounds: lon [114.2855, 114.2995], lat [30.5772, 30.5980]
      const minLon = 114.2850, maxLon = 114.2996;
      const minLat = 30.5770, maxLat = 30.5982;
      const padX = 48, padY = 30;
      const w = 560 - padX * 2;
      const h = 430 - padY * 2;
      const x = padX + ((lon - minLon) / (maxLon - minLon)) * w;
      const y = padY + (1 - (lat - minLat) / (maxLat - minLat)) * h;
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    // Speech Engine (Web Speech API with graceful fallback)
    function updateSpeechUI() {
      const ui = t();
      const wf = $('waveform');
      const status = $('speechStatus');
      const pauseBtn = $('pauseResumeBtn');
      const replayBtn = $('replayBtn');
      const stopBtn = $('stopSpeechBtn');

      if (!state.speech.supported) {
        wf.classList.remove('active');
        status.textContent = ui.speechUnavailable;
        pauseBtn.disabled = true;
        replayBtn.disabled = true;
        stopBtn.disabled = true;
        return;
      }

      if (state.speech.speaking && !state.speech.paused) {
        wf.classList.add('active');
        status.textContent = ui.speechPlaying;
        pauseBtn.textContent = ui.pause;
        pauseBtn.disabled = false;
        stopBtn.disabled = false;
      } else if (state.speech.speaking && state.speech.paused) {
        wf.classList.remove('active');
        status.textContent = ui.speechPaused;
        pauseBtn.textContent = ui.resume;
        pauseBtn.disabled = false;
        stopBtn.disabled = false;
      } else {
        wf.classList.remove('active');
        status.textContent = ui.speechReady;
        pauseBtn.textContent = ui.pause;
        pauseBtn.disabled = true;
        stopBtn.disabled = true;
      }
      replayBtn.disabled = !state.speech.lastText;
    }

    function speakText(text, lang) {
      guide?.dialog.stop();
      text=window.StreetGuide?.spoken(text)??text;
      if (window.T04VoicePlayer) {
        state.speech.lastText = text;
        state.speech.lastLang = lang;
        state.speech.supported = true;
        const rate = Number($('rateSelect')?.value) || 1;
        window.T04VoicePlayer.speak(text, {
          lang,
          rate,
          onState(s) {
            state.speech.speaking = Boolean(s.speaking);
            state.speech.paused = Boolean(s.paused);
            if (s.unavailable) state.speech.supported = false;
            updateSpeechUI();
            if (s.error) $('speechStatus').textContent = t().speechUnavailable;
          }
        });
        return;
      }
      if (!state.speech.supported) {
        updateSpeechUI();
        return;
      }
      try {
        stopSpeech();
        const utter = new SpeechSynthesisUtterance(text.replace(/\[(?:SRC|G)-[^\]]+\]/g, '').replace(/ · /g, lang === 'en' ? '. ' : '。'));
        state.speech.utterance = utter;
        const targetLang = lang === 'en' ? 'en-US' : 'zh-CN';
        utter.lang = targetLang;
        utter.rate = Number($('rateSelect').value) || 1;
        const voices = window.speechSynthesis.getVoices() || [];
        const match = voices.filter(v => v.lang?.toLowerCase().startsWith(lang))
          .sort((a,b) => Number(b.localService) - Number(a.localService) ||
            Number(b.lang === targetLang) - Number(a.lang === targetLang))[0];
        if (match) utter.voice = match;

        state.speech.lastText = text;
        state.speech.lastLang = lang;
        state.speech.speaking = true;
        state.speech.paused = false;
        updateSpeechUI();

        utter.onend = utter.onerror = event => {
          if (state.speech.utterance !== utter) return;
          state.speech.utterance = null;
          state.speech.speaking = state.speech.paused = false;
          updateSpeechUI();
          if (event?.error) $('speechStatus').textContent = t().speechUnavailable;
        };
        window.speechSynthesis.speak(utter);
      } catch {
        state.speech.supported = false;
        updateSpeechUI();
      }
    }

    function stopSpeech() {
      guide?.dialog.stop();
      if (window.T04VoicePlayer) {
        window.T04VoicePlayer.stop();
        state.speech.utterance = null;
        state.speech.speaking = false;
        state.speech.paused = false;
        updateSpeechUI();
        return;
      }
      state.speech.utterance = null;
      if (state.speech.supported) {
        try {
          window.speechSynthesis.cancel();
          if (state.speech.paused) window.speechSynthesis.resume();
        } catch {}
      }
      state.speech.speaking = false;
      state.speech.paused = false;
      updateSpeechUI();
    }

    function togglePauseSpeech() {
      if (window.T04VoicePlayer) {
        window.T04VoicePlayer.togglePause();
        return;
      }
      if (!state.speech.supported || !state.speech.speaking) return;
      if (state.speech.paused) {
        window.speechSynthesis.resume();
        state.speech.paused = false;
      } else {
        window.speechSynthesis.pause();
        state.speech.paused = true;
      }
      updateSpeechUI();
    }

    // Render SVG Heritage Map
    function renderMap() {
      const svg = $('heritageMap');
      const isEn = state.lang === 'en';
      // Schematic Yangtze River along SE edge (east of Yanjiang Ave)
      const pJhg = project(114.29183, 30.57856);
      const pSql = project(114.29682, 30.58897);

      const riverPath = `M ${pJhg.x + 28} 430 L ${pJhg.x + 36} ${pJhg.y} L ${pSql.x + 24} ${pSql.y} L 560 110 L 560 430 Z`;
      const yanjiangLine = `M ${pJhg.x + 8} 415 L ${pJhg.x + 12} ${pJhg.y} L ${pSql.x + 6} ${pSql.y} L 535 120`;

      // Subtle schematic historic avenues
      const pZsa1 = project(114.28693, 30.58614);
      const pDzm = project(114.29171, 30.59655);
      const pXianan = project(114.29043, 30.58507);
      const pBagong = project(114.29437, 30.58858);

      let html = `
        <defs>
          <pattern id="mapGrid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0V28" fill="none" stroke="#E7DFCF" stroke-width="0.6"/>
          </pattern>
        </defs>
        <rect x="0" y="0" width="560" height="430" fill="#F6F1E5"/>
        <rect x="0" y="0" width="560" height="430" fill="url(#mapGrid)"/>
        <!-- Yangtze River -->
        <path d="${riverPath}" fill="#DCE5E1" stroke="#B9CBC4" stroke-width="1.2"/>
        <g fill="none" stroke="#C3D3CD" stroke-width="1" stroke-linecap="round">
          <path d="M ${pJhg.x + 70} 400 q 8 -6 16 0 t 16 0"/>
          <path d="M ${pSql.x + 52} ${pSql.y + 60} q 8 -6 16 0 t 16 0"/>
        </g>
        <text x="485" y="345" fill="#4F6E67" font-size="12" font-family="Songti SC, STSong, Noto Serif SC, serif" letter-spacing="3" transform="rotate(-55 485 345)">${isEn ? 'YANGTZE RIVER' : '长  江'}</text>

        <!-- Hankou · Jiang'an seal -->
        <g transform="translate(16 16)" aria-hidden="true">
          <rect width="38" height="38" rx="3" fill="#9E3B2E" opacity="0.92"/>
          <rect x="2.5" y="2.5" width="33" height="33" rx="2" fill="none" stroke="#FFFDF8" stroke-opacity="0.6" stroke-width="0.8"/>
          <g fill="#FFFDF8" font-size="13" font-weight="700" font-family="Songti SC, STSong, Noto Serif SC, serif" text-anchor="middle">
            <text x="27" y="17">江</text><text x="27" y="32">岸</text>
            <text x="11" y="17">汉</text><text x="11" y="32">口</text>
          </g>
        </g>

        <!-- Compass -->
        <g transform="translate(36 392)" fill="none" stroke="#7A7368" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle r="13" stroke="#CABFAB"/>
          <path d="M0 -9 L3.2 2 L0 0 L-3.2 2 Z" fill="#9E3B2E" stroke="#9E3B2E"/>
          <path d="M0 9 L3.2 2 M0 9 L-3.2 2"/>
          <text y="-17" text-anchor="middle" fill="#7A7368" stroke="none" font-size="9.5" font-family="Songti SC, STSong, Noto Serif SC, serif">${isEn ? 'N' : '北'}</text>
        </g>

        <!-- Schematic Street Grid -->
        <g stroke="#DCD2C0" stroke-width="1.4" fill="none" stroke-linecap="round">
          <path d="${yanjiangLine}" stroke="#C7BBA5" stroke-width="2.4"/>
          <path d="M ${pXianan.x - 40} ${pXianan.y + 85} L ${pBagong.x + 20} ${pBagong.y - 40}"/>
          <path d="M ${pZsa1.x - 20} ${pZsa1.y + 90} L ${pZsa1.x + 70} ${pZsa1.y - 110}"/>
          <path d="M 85 ${pDzm.y + 8} L ${pDzm.x + 120} ${pDzm.y - 24}"/>
          <path d="M 110 ${pXianan.y + 20} L 420 ${pXianan.y - 16}" stroke-dasharray="3 4"/>
        </g>

        <!-- Street Labels -->
        <g fill="#8A8071" font-size="10.5" letter-spacing="0.5">
          <text x="${pJhg.x + 18}" y="${pJhg.y - 36}" transform="rotate(-62 ${pJhg.x + 18} ${pJhg.y - 36})">${isEn ? 'Yanjiang Ave' : '沿江大道'}</text>
          <text x="92" y="${pDzm.y + 22}">${isEn ? 'Jinghan Ave' : '京汉大道'}</text>
          <text x="72" y="${pZsa1.y + 52}" transform="rotate(-55 72 ${pZsa1.y + 52})">${isEn ? 'Zhongshan Ave' : '中山大道'}</text>
        </g>

        <!-- Walking trail hint between 12 buildings -->
        <polyline
          fill="none"
          stroke="rgba(158,59,46,0.32)"
          stroke-width="1.5"
          stroke-dasharray="4 4"
          points="${['wb-jhgbwg','pinghedabaochang','taixingli','xianan','wb-whmsg-hk','baoyuanli','wb-ztybwg','tongxingli','bagong','bayi-meeting','songqingling-hankou','dazhimen']
            .map((id) => {
              const b = state.buildings.find((x) => x.id === id);
              if (!b) return '';
              const pt = project(b.lon, b.lat);
              return `${pt.x},${pt.y}`;
            }).filter(Boolean).join(' ')}"
        />
      `;

      // Render nodes (active last so it sits on top)
      const ordered = [...state.buildings].sort((a, b) => (a.id === state.selectedId ? 1 : b.id === state.selectedId ? -1 : 0));

      for (const b of ordered) {
        const pt = project(b.lon, b.lat);
        const isActive = b.id === state.selectedId;
        const matchesCat = state.category === 'all' || b.category === state.category;
        const off = MAP_OFFSETS[b.id] || { dx: 10, dy: 4, anchor: 'start' };
        const shortLabel = isEn
          ? ['Bagong','Pinghe','Customs',"Xian’an",'Zhan','Art Museum','Dazhimen','Taixing','Tongxing','Baoyuan','Aug 7','Soong'][b.order-1]
          : b.name.zh.replace(/（.*?）|·.*$/g, '').replace('纪念馆', '').replace('博物馆', '');

        html += `
          <g class="map-node ${isActive ? 'active' : ''} ${matchesCat ? '' : 'dimmed'}"
             data-id="${b.id}" tabindex="0" role="button"
             aria-label="${escapeHtml(isEn ? b.name.en : b.name.zh)}">
            ${isActive ? `<circle class="pin-halo" cx="${pt.x}" cy="${pt.y}" r="14" fill="rgba(158,59,46,0.12)" stroke="#9E3B2E" stroke-width="1" stroke-dasharray="2 2.5"/>` : ''}
            <circle class="pin-dot" cx="${pt.x}" cy="${pt.y}" r="${isActive ? 7.5 : 5.5}"
              fill="${isActive ? '#9E3B2E' : '#FFFDF8'}"
              stroke="#9E3B2E"
              stroke-width="${isActive ? 2 : 1.8}"/>
            <text class="pin-label" x="${pt.x + off.dx}" y="${pt.y + off.dy}" text-anchor="${off.anchor}">${escapeHtml(shortLabel)}</text>
          </g>
        `;
      }

      svg.innerHTML = html;

      svg.querySelectorAll('.map-node').forEach((node) => {
        const pick = () => selectBuilding(node.dataset.id);
        node.addEventListener('click', pick);
        node.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pick();
          }
        });
      });
    }

    function renderBuildingStrip() {
      const strip = $('buildingStrip');
      const isEn = state.lang === 'en';
      const list = state.buildings.filter((b) => state.category === 'all' || b.category === state.category);
      strip.innerHTML = list.map((b) => {
        const num = String(b.order).padStart(2, '0');
        const label = isEn ? b.name.en.replace(/\s*·.*$/, '') : b.name.zh.replace(/\s*·.*$/, '');
        return `
          <button type="button" class="b-chip ${b.id === state.selectedId ? 'active' : ''}" data-id="${b.id}">
            <span class="b-chip-num">${num}</span>
            <span class="b-chip-name">${escapeHtml(label)}</span>
          </button>
        `;
      }).join('');
      strip.querySelectorAll('.b-chip').forEach((btn) => {
        btn.addEventListener('click', () => selectBuilding(btn.dataset.id));
      });
    }

    function reference(s, en) {
      if (s.url) return `<a href="${escapeHtml(s.url)}" title="${escapeHtml(s.doc)}" target="_blank" rel="noopener noreferrer">${StreetGuide.cite(s,en)} ↗</a>`;
      return StreetGuide.cite(s,en);
    }

    function renderDossier() {
      const b = state.buildings.find((x) => x.id === state.selectedId) || state.buildings[0];
      if (!b) return;
      const isEn = state.lang === 'en';
      const ui = t();
      const num = String(b.order).padStart(2, '0');
      atlasControls();
      renderQuickPrompts();
      const nearbyHtml = b.nearby.map((n) => {
        const nb = state.buildings.find((x) => x.id === n.id);
        if (!nb) return '';
        const nbName = isEn ? nb.name.en.replace(/\s*·.*$/, '') : nb.name.zh.replace(/\s*·.*$/, '');
        return `<button type="button" class="nearby-btn" data-jump="${nb.id}">${escapeHtml(nbName)} · ${n.distanceM}m</button>`;
      }).join('');

      const followUps = (b.followUps[state.lang] || b.followUps.zh).map((q) =>
        `<button type="button" class="followup-btn" data-ask="${escapeHtml(q)}">${escapeHtml(q)}</button>`
      ).join('');

      $('dossierCard').innerHTML = `
        <div class="dossier-inner">
        <div class="dossier-top">
          <div class="dossier-plate">
            <span class="plate-num">${num}</span>
            ${buildingGlyph(b)}
          </div>
          <div>
            <div class="dossier-kicker">
              <span class="kicker-cat">NO.${num}${ui.catNames[b.category] ? ' · ' + escapeHtml(ui.catNames[b.category]) : ''}</span>
              ${b.sources.map(s => `<span class="src-tag">${ICON.seal}${reference(s, isEn)}</span>`).join('')}
            </div>
            <h3 class="dossier-title">${escapeHtml(isEn ? b.name.en : b.name.zh)}</h3>
            <p class="dossier-sub">${escapeHtml(isEn ? b.name.zh : b.name.en)}</p>
          </div>
          <button type="button" class="btn btn-primary" id="speakDossierBtn" ${state.speech.supported ? '' : 'disabled'}>
            ${ICON.speaker}
            <span>${ui.speakDossier}</span>
          </button>
        </div>

        <p class="dossier-prose">${escapeHtml(isEn ? b.summary.en : b.summary.zh)}</p>
        <button class="ask-jump" type="button">${isEn?'Ask the guide':'问讲解员'} ↓</button>
        ${BUILDING_IMG[b.id] ? `<figure class="dossier-photo-wrap"><figcaption>${isEn?"AI illustration · Not a documentary photo":"AI 辅助生成示意 · 非实景"}</figcaption><img class="dossier-photo" src="${BUILDING_IMG[b.id]}" alt="${escapeHtml(isEn ? b.name.en : b.name.zh)}" loading="eager" decoding="async" /></figure>` : ''}

        <div class="facts-caption">${ICON.info}<span>${ui.labels.visitInfo}</span></div>
        <dl class="facts-grid">
          <div class="fact-item">
            <dt>${ui.labels.year}</dt>
            <dd>${escapeHtml(isEn ? b.year.en : b.year.zh)}</dd>
          </div>
          <div class="fact-item">
            <dt>${ui.labels.address}</dt>
            <dd>${escapeHtml(isEn ? b.address.en : b.address.zh)}</dd>
          </div>
          <div class="fact-item">
            <dt>${ui.labels.hours}</dt>
            <dd class="${b.hours.raw === null ? 'fact-null' : ''}">${escapeHtml(isEn ? b.hours.en : b.hours.zh)}</dd>
          </div>
          <div class="fact-item">
            <dt>${ui.labels.price}</dt>
            <dd class="${b.price.raw === null ? 'fact-null' : ''}">${escapeHtml(isEn ? b.price.en : b.price.zh)}</dd>
          </div>
        </dl>

        <div class="nearby-row">
          <span>${ICON.walk}${ui.labels.nearby}</span>
          ${nearbyHtml}
        </div>

        <div class="followup-row">${followUps}</div>
        <section class="print-sources">
          <h4>${isEn?'Sources for this stop':'本页史料出处'}</h4>
          ${b.sources.map(s=>`<p>${StreetGuide.cite(s,isEn)}　${escapeHtml(s.doc)} · ${escapeHtml(s.checkedAt)}</p>`).join('')}
        </section>
        </div>
      `;

      $('dossierCard').querySelector('.ask-jump').onclick=()=>{$('askForm').scrollIntoView({block:'center'});$('askInput').focus({preventScroll:true})};
      $('speakDossierBtn').addEventListener('click', () => {
        speakText(StreetGuide.story(b,state.lang), state.lang);
      });

      $('dossierCard').querySelectorAll('[data-jump]').forEach((btn) => {
        btn.addEventListener('click', () => selectBuilding(btn.dataset.jump));
      });
      $('dossierCard').querySelectorAll('[data-ask]').forEach((btn) => {
        btn.addEventListener('click', () => submitQuestion(btn.dataset.ask));
      });
    }

    function selectBuilding(id) {
      if (!state.buildings.some((b) => b.id === id)) return;
      if(guide)guide.reset();
      if(state.messages.at(-1)?.pending)state.messages.pop();
      $('streetMap').hidden=true;
      state.selectedId=id;
      state.category='all';renderFilters();renderMessages();
      renderMap();
      renderBuildingStrip();
      renderDossier();
    }

    function renderFilters() {
      const wrap = $('categoryFilters');
      wrap.innerHTML = t().categories.map((c) => `
        <button type="button" class="pill" data-cat="${c.key}" aria-pressed="${state.category === c.key}">${escapeHtml(c.label)}</button>
      `).join('');
      wrap.querySelectorAll('.pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.category = btn.dataset.cat;
          const visible = state.buildings.filter((b) => state.category === 'all' || b.category === state.category);
          if (visible.length && !visible.some((b) => b.id === state.selectedId)) {
            state.selectedId = visible[0].id;
          }
          renderFilters();
          renderMap();
          renderBuildingStrip();
          renderDossier();renderMessages();
        });
      });
    }

    function renderQuickPrompts() {
      const wrap = $('quickPrompts');
      const b=state.buildings.find(row=>row.id===state.selectedId);
      const prompts=[...new Set([...(b?.followUps?.[state.lang]||[]),...t().quickPrompts])];
      wrap.innerHTML = prompts.slice(0,4).map((q) =>
        `<button type="button" class="followup-btn" data-quick="${escapeHtml(q)}">${escapeHtml(q)}</button>`
      ).join('');
      wrap.querySelectorAll('[data-quick]').forEach((btn) => {
        btn.addEventListener('click', () => submitQuestion(btn.dataset.quick));
      });
    }

    function renderMessages() {
      const stream = $('chatStream');
      const ui = t();

      if (state.messages.length === 0) {
        const b=state.buildings.find(x=>x.id===state.selectedId);
        const en=state.lang==='en';
        const neighbors=(b?.nearby||[]).map(n=>({...n,site:state.buildings.find(s=>s.id===n.id)})).filter(n=>n.site).slice(0,2);
        stream.innerHTML = `
          <div class="msg">
            <div class="msg-a">
              <div class="msg-a-head">
                <span class="badge">${ICON.archive}<span>${ui.labels.verifiedTag}</span></span>
                <span>${escapeHtml(b?.name[state.lang] || '')}</span>
              </div>
              <div class="msg-body">${escapeHtml(state.lang==='en'?'Pick a building to start. Ask who built it, when it opened, or how to get there. Each fact comes with a source.':'选一栋老房子，从窗棂、砖墙或街巷问起。想去看看，也可以问我怎么坐地铁。每条史实都能展开查出处。')}</div>
            </div>
            <section class="pairings"><h3>${en?'See the neighbourhood':'与邻近建筑对读'}</h3>
             ${neighbors.map(({site,distanceM})=>{
                const q=en?`Compare ${b.name.en} and ${site.name.en}?`:`${b.name.zh}和${site.name.zh}有什么区别？`;
                return `<button type="button" data-compare="${escapeHtml(q)}"><span>${escapeHtml(site.name[state.lang])}</span><small>${en?'Straight line · ':'直线约 '}${distanceM} m</small><b aria-hidden="true">↗</b></button>`;
              }).join('')}
            </section>
          </div>
        `;
        stream.querySelectorAll('[data-compare]').forEach(btn=>btn.onclick=()=>submitQuestion(btn.dataset.compare));
        return;
      }

      stream.innerHTML = state.messages.map((m, idx) => {
        const ansLang = m.lang || state.lang;
        const l = UI[ansLang].labels;
        const sourcesHtml = m.sources && m.sources.length > 0 ? `
          <details class="source-card" ${idx === state.messages.length - 1 && m.sources.length <= 2 ? 'open' : ''}>
            <summary>
              <span>${ICON.seal}${l.sourceSummary}（${m.sources.length}）</span>
              <span>${l.viewSources}${ICON.chevron}</span>
            </summary>
            <div class="source-list">
              ${m.sources.map((s) => `
                <div class="source-row">
                  <div class="source-meta">
                    <span>${escapeHtml(ansLang === 'en' ? s.buildingNameEn : s.buildingName)}</span>
                    <span>${reference(s, ansLang === 'en')} ${escapeHtml(ansLang === 'en' && s.page ? 'Wuhan Tourism Product Handbook 2026' : s.doc)}</span>
                    <span>${l.checkedAt} ${escapeHtml(s.checkedAt)}</span>
                  </div>
                  <div class="source-fact">${escapeHtml(s.factSummary)}</div>
                </div>
              `).join('')}
            </div>
          </details>
        ` : '';

        const followUpsHtml = m.followUps && m.followUps.length ? `
          <div class="followup-row" style="margin-top:12px;">
            ${m.followUps.slice(0, 3).map((q) => `<button type="button" class="followup-btn" data-follow="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join('')}
          </div>
        ` : '';

        return `
          <div class="msg">
            <div class="msg-q">${escapeHtml(m.question)}</div>
            <div class="msg-a ${m.unverified ? 'unverified' : ''}">
              <div class="msg-a-head">
                <span class="badge ${m.unverified ? 'guard' : ''}">${m.unverified ? ICON.guard : ICON.verified}<span>${m.pending?(ansLang==='en'?'Reading':'导览中'):m.failed?(ansLang==='en'?'Connection lost':'连接中断'):m.unverified?l.guardTag:l.verifiedTag}</span></span>
                <button type="button" class="btn btn-ghost" data-speak-idx="${idx}" ${state.speech.supported ? '' : 'disabled'}>
                  ${ICON.speaker}
                  <span>${UI[ansLang].speakAnswer}</span>
                </button>
              </div>
              <div class="msg-body ${m.pending?'answer-preview':''}">${escapeHtml(m.answer)}</div>
              ${m.unverified && !m.failed ? `<div class="guard-note">${ICON.archive}<span>${l.guardNote}</span></div>` : ''}
              ${sourcesHtml}
              ${followUpsHtml}
            </div>
          </div>
        `;
      }).join('');

      stream.querySelectorAll('[data-speak-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = state.messages[Number(btn.dataset.speakIdx)];
          if (item && !item.pending) speakText(item.raw||item.answer, item.lang || state.lang);
        });
      });

      stream.querySelectorAll('[data-follow]').forEach((btn) => {
        btn.addEventListener('click', () => submitQuestion(btn.dataset.follow));
      });

      const latest = stream.lastElementChild;
      stream.scrollTop += latest.getBoundingClientRect().top - stream.getBoundingClientRect().top - 12;
    }

    function renderJudgeCard() {
      const box = $('aiJudgeCard');
      if (!box) return;
      const isEn = state.lang === 'en';
      const jui = t().judge;
      const rec = state.judgement;

      const auditBadge = state.judgementTotal > 0
        ? `<span class="ai-pill">${escapeHtml(jui.auditCount)} ${state.judgementTotal}${state.overrideTotal ? ` · ${isEn ? 'OVR' : '覆写'} ${state.overrideTotal}` : ''}</span>`
        : '';

      if (!rec) {
        box.innerHTML = `
          <div class="ai-judge-head">
            <span class="ai-judge-title">${ICON.verified}<span>${escapeHtml(jui.title)}</span></span>
            <div class="ai-judge-meta">${auditBadge}</div>
          </div>
          <p class="ai-judge-reason">${escapeHtml(jui.idleHint)}</p>
          <div class="ai-judge-chips">
            ${jui.sampleBtns.map((s) => `<button type="button" class="ai-chip-btn" data-judge-sample="${escapeHtml(s.q)}">${escapeHtml(s.label)}</button>`).join('')}
          </div>
        `;
        box.querySelectorAll('[data-judge-sample]').forEach((btn) => {
          btn.addEventListener('click', () => submitQuestion(btn.dataset.judgeSample));
        });
        return;
      }

      const pillCls = rec.decision === 'VERIFIED_LOCATED'
        ? 'ai-pill-verified'
        : rec.decision === 'REDLINE_BLOCKED'
          ? 'ai-pill-redline'
          : 'ai-pill-warn';
      const confPct = Math.round((Number(rec.confidence) || 0) * 100);
      const statusTag = rec.overridden
        ? `<span class="ai-pill ai-pill-verified">${escapeHtml(jui.overriddenTag)}</span>`
        : rec.needs_human_review
          ? `<span class="ai-pill ai-pill-warn">${escapeHtml(jui.reviewTag)}</span>`
          : `<span class="ai-pill">${escapeHtml(jui.autoTag)}</span>`;

      const buildingsHtml = Array.isArray(rec.matched_buildings) && rec.matched_buildings.length
        ? `<div class="ai-judge-chips">
            <span class="ai-pill">${escapeHtml(rec.decision === 'DISAMBIGUATE_NEEDED' ? jui.candidatesLabel : jui.locatedLabel)}</span>
            ${rec.matched_buildings.map((m) => `
              <button type="button" class="ai-chip-btn" data-judge-pick="${escapeHtml(m.id)}" data-judge-ask="${escapeHtml(isEn ? 'Tell me about ' + m.nameEn : m.name + '有什么看点？')}">
                ${String(m.order || '').padStart(2, '0')} ${escapeHtml(isEn ? m.nameEn : m.name)}
              </button>
            `).join('')}
          </div>`
        : '';

      const citationsHtml = Array.isArray(rec.citations) && rec.citations.length
        ? `<div class="ai-judge-chips">
            <span class="ai-pill">${escapeHtml(jui.citationsLabel)}</span>
            ${rec.citations.slice(0, 5).map((c) => `<span class="src-tag">${ICON.seal}[${escapeHtml(c.code || c.id)}]</span>`).join('')}
          </div>`
        : '';

      const risksHtml = Array.isArray(rec.risk_flags) && rec.risk_flags.length
        ? `<div class="ai-judge-chips">
            <span class="ai-pill ai-pill-redline">${escapeHtml(jui.riskLabel)}</span>
            ${rec.risk_flags.map((f) => `<span class="ai-pill ai-pill-warn">${escapeHtml(jui.riskFlags[f] || jui.reviewTag)}</span>`).join('')}
          </div>`
        : '';

      const lastOverride = Array.isArray(rec.overrides) && rec.overrides.length
        ? rec.overrides[rec.overrides.length - 1]
        : null;
      const trailHtml = lastOverride
        ? `<div class="ai-override-trail">
            ${escapeHtml(isEn ? 'Override Audit' : '人工覆写留痕')} #${rec.overrides.length} · ${escapeHtml(lastOverride.operator)} (${escapeHtml(lastOverride.from)} → ${escapeHtml(lastOverride.to)})：${escapeHtml(lastOverride.note)}
          </div>`
        : '';

      const defaultTargetBuilding = rec.matched_buildings?.[0]?.id || state.selectedId || state.buildings[0]?.id || 'bagong';
      const overrideFormHtml = state.overrideOpen
        ? `<form class="ai-override-form" id="aiOverrideForm">
            <div class="ai-override-grid">
              <select id="aiOverrideDecision" class="ai-override-select" aria-label="覆写裁决结论">
                ${Object.entries(jui.decisions).map(([code, label]) =>
                  `<option value="${code}" ${rec.decision === code ? 'selected' : ''}>${escapeHtml(label)}</option>`
                ).join('')}
              </select>
              <select id="aiOverrideBuilding" class="ai-override-select" aria-label="${escapeHtml(jui.overrideSelectBuilding)}">
                ${state.buildings.map((b) =>
                  `<option value="${escapeHtml(b.id)}" ${b.id === defaultTargetBuilding ? 'selected' : ''}>${String(b.order).padStart(2, '0')} ${escapeHtml(isEn ? b.name.en : b.name.zh)}</option>`
                ).join('')}
              </select>
            </div>
            <input type="text" id="aiOverrideNote" class="ai-override-input" maxlength="200" placeholder="${escapeHtml(jui.overrideNotePlaceholder)}" />
            ${state.overrideError ? `<div class="ai-override-err">${escapeHtml(state.overrideError)}</div>` : ''}
            <div class="ai-judge-actions">
              <button type="submit" class="btn btn-primary ai-override-btn" id="aiOverrideSubmitBtn">${escapeHtml(jui.overrideSubmit)}</button>
              <button type="button" class="btn ai-override-btn" id="aiOverrideCancelBtn">${escapeHtml(jui.overrideCancel)}</button>
            </div>
          </form>`
        : '';

      box.innerHTML = `
        <div class="ai-judge-head">
          <span class="ai-judge-title">${rec.decision === 'VERIFIED_LOCATED' ? ICON.verified : ICON.guard}<span>${escapeHtml(jui.title)}</span></span>
          <div class="ai-judge-meta">
            <span class="ai-pill">${escapeHtml(jui.confidence)} ${confPct}%</span>
            <span class="ai-pill">${escapeHtml(jui.model)}: ${state.lang==='en'?'Archive':'馆藏资料'}</span>
            <span class="ai-pill">${state.lang==='en'?'Reviewed':'已核对'}</span>
            ${auditBadge}
          </div>
        </div>
        <div class="ai-judge-verdict-row">
          <span class="ai-pill ${pillCls}">${escapeHtml(jui.decisions[rec.decision] || jui.reviewTag)}</span>
          ${statusTag}
          <span class="ai-pill">${escapeHtml(rec.id || '')}</span>
        </div>
        <p class="ai-judge-reason">${escapeHtml(rec.reasoning || '')}</p>
        ${buildingsHtml}
        ${citationsHtml}
        ${risksHtml}
        ${trailHtml}
        <div class="ai-judge-foot">
          <div class="ai-judge-actions">
            <button type="button" class="btn ai-override-btn" id="aiOverrideToggleBtn">
              ${escapeHtml(state.overrideOpen ? jui.overrideCancel : jui.overrideBtn)}
            </button>
            ${jui.sampleBtns.map((s) => `<button type="button" class="ai-chip-btn" data-judge-sample="${escapeHtml(s.q)}">${escapeHtml(s.label)}</button>`).join('')}
          </div>
        </div>
        ${overrideFormHtml}
      `;

      box.querySelectorAll('[data-judge-sample]').forEach((btn) => {
        btn.addEventListener('click', () => submitQuestion(btn.dataset.judgeSample));
      });
      box.querySelectorAll('[data-judge-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const bid = btn.dataset.judgePick;
          selectBuilding(bid);
          if (rec.decision === 'DISAMBIGUATE_NEEDED' && btn.dataset.judgeAsk) {
            submitQuestion(btn.dataset.judgeAsk);
          }
        });
      });
      const toggleBtn = $('aiOverrideToggleBtn');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
          state.overrideOpen = !state.overrideOpen;
          state.overrideError = '';
          renderJudgeCard();
        });
      }
      const cancelBtn = $('aiOverrideCancelBtn');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
          state.overrideOpen = false;
          state.overrideError = '';
          renderJudgeCard();
        });
      }
      const ovForm = $('aiOverrideForm');
      if (ovForm) {
        const decSel = $('aiOverrideDecision');
        const bldSel = $('aiOverrideBuilding');
        const syncBldVisibility = () => {
          if (bldSel) bldSel.disabled = decSel.value !== 'VERIFIED_LOCATED';
        };
        decSel.addEventListener('change', syncBldVisibility);
        syncBldVisibility();
        ovForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          await submitOverride({
            id: rec.id,
            decision: decSel.value,
            buildingId: decSel.value === 'VERIFIED_LOCATED' ? bldSel.value : undefined,
            note: ($('aiOverrideNote').value || '').trim()
          });
        });
      }
    }

    async function submitOverride({ id, decision, buildingId, note }) {
      const btn = $('aiOverrideSubmitBtn');
      if (btn) btn.disabled = true;
      state.overrideError = '';
      try {
        const res = await fetch('./api/ai/judge/override', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id,
            decision,
            buildingId,
            note: note || (state.lang === 'en' ? 'Manual guide verification override' : '导览员人工核验覆写')
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          state.overrideError = data.error || (state.lang === 'en' ? 'Override failed' : '覆写失败，请检查输入');
          renderJudgeCard();
          return;
        }
        state.judgement = data.judgement || data;
        state.overrideOpen = false;
        state.overrideError = '';
        await loadRecentJudgements(false);
        if (state.judgement.matched_buildings && state.judgement.matched_buildings.length === 1) {
          selectBuilding(state.judgement.matched_buildings[0].id);
        }
        renderJudgeCard();
      } catch {
        state.overrideError = state.lang === 'en' ? 'Unable to reach local server.' : '本地服务暂时不可用，覆写未保存。';
        renderJudgeCard();
      }
    }

    async function loadRecentJudgements(restoreLatest = true) {
      try {
        const res = await fetch('./api/ai/judgements?limit=10');
        if (!res.ok) return;
        const data = await res.json();
        if (!data.ok) return;
        state.judgementTotal = Number(data.total) || 0;
        state.overrideTotal = Number(data.overrideCount) || 0;
        if (restoreLatest && !state.judgement && Array.isArray(data.judgements) && data.judgements.length) {
          state.judgement = data.judgements[0];
        }
      } catch {}
    }


    let guide;
    function atlasControls() {
      const en=state.lang==='en';
      $('atlasToggle').textContent=$('streetMap').hidden?(en?'Map':'街区地图'):(en?'Close map':'收起地图');
      $('atlasToggle').setAttribute('aria-expanded',String(!$('streetMap').hidden));
      $('turnLeaf').textContent=en?'Next →':'下一站 →';
      $('sitePicker').setAttribute('aria-label',en?'Choose a site':'选择建筑');
      $('sitePicker').innerHTML=state.buildings.map(b=>`<option value="${escapeHtml(b.id)}" ${b.id===state.selectedId?'selected':''}>${String(b.order).padStart(2,'0')}　${escapeHtml(b.name[state.lang])}</option>`).join('');
      $('navTourLink').href='./tour.html?b='+encodeURIComponent(state.selectedId)+'&lang='+state.lang;
      guide?.dialog.refresh();
    }

    function bindGuide(){
      guide=StreetGuide.bind({
        input:$('askInput'),send:submitQuestion,lang:()=>state.lang,rate:$('rateSelect'),button:$('askSubmitBtn'),stream:$('chatStream'),
        scope:()=>({buildingId:state.selectedId,channel:'pc'}),
        insert:question=>{const row={question};state.messages.push(row);return row},
        render:renderMessages,
        onState:s=>{state.speech.speaking=s.speaking;state.speech.paused=s.paused;updateSpeechUI()},
        finish:data=>{
          state.speech.lastText=data.answer;
          state.speech.lastLang=data.lang;
          if(data.matchedBuildings.length===1 && data.matchedBuildings[0].id!==state.selectedId){
            state.selectedId=data.matchedBuildings[0].id;
            state.category='all';renderFilters();renderMap();renderBuildingStrip();renderDossier();
          }
          updateSpeechUI();
        }
      });
      $('sitePicker').addEventListener('change',e=>selectBuilding(e.target.value));
      $('atlasToggle').addEventListener('click',()=>{$('streetMap').hidden=!$('streetMap').hidden;atlasControls()});
      $('turnLeaf').addEventListener('click',()=>{
        const current=state.buildings.find(b=>b.id===state.selectedId);
        const visited=state.route??=new Set();
        visited.add(current.id);
        if(visited.size===state.buildings.length){visited.clear();visited.add(current.id)}
        const id=current.nearby.find(b=>!visited.has(b.id))?.id || state.buildings.find(b=>!visited.has(b.id))?.id;
        if(id)selectBuilding(id);
      });
    }

    function submitQuestion(rawText) {return guide?.ask(rawText)}

    async function openSourcesDrawer() {
      $('drawerBackdrop').classList.add('open');
      $('sourcesDrawer').classList.add('open');
      $('sourcesDrawer').setAttribute('aria-hidden', 'false');

      if (!state.sourcesCache) {
        try {
          const res = await fetch('./api/sources');
          if (!res.ok) throw new Error();
          state.sourcesCache = await res.json();
        } catch {
          $('drawerBody').textContent = state.lang === 'en' ? 'Could not load sources. Please retry.' : '暂时无法加载出处，请重试。';
          return;
        }
      }
      renderSourcesDrawer();
    }

    function closeSourcesDrawer() {
      $('drawerBackdrop').classList.remove('open');
      $('sourcesDrawer').classList.remove('open');
      $('sourcesDrawer').setAttribute('aria-hidden', 'true');
    }

    function renderSourcesDrawer() {
      if (!state.sourcesCache) return;
      const isEn = state.lang === 'en';
      const rows = state.sourcesCache.items.map((item) => `
        <tr>
          <td class="num">${String(item.order).padStart(2, '0')}</td>
          <td><strong>${escapeHtml(isEn ? item.name.en : item.name.zh)}</strong><div class="src-addr">${escapeHtml(isEn ? item.address.en : item.address.zh)}</div></td>
          <td>${escapeHtml(isEn ? item.year.en : item.year.zh)}</td>
          <td>${item.sources.map(s => reference(s, isEn)).join('<br>')}</td>
        </tr>
      `).join('');

      $('drawerBody').innerHTML = `
        <p class="drawer-lede">
          ${isEn
            ? 'Page numbers refer to the 2026 Wuhan Tourism Product Handbook. Links open the original public records.'
            : '页码对应《武汉旅游产品手册2026》。点击公开资料可查看政府原文，下载清单可查双语摘要和年代说明。'}
        </p>
        <table class="src-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${isEn ? 'Building & Address' : '建筑名称与核实地址'}</th>
              <th>${isEn ? 'Verified Era' : '建造/关键年代'}</th>
              <th>${isEn ? 'Citation' : '出处编号'}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="null-note">
          ${isEn ? 'Check current prices and opening hours with each venue. No verified historical record found means the local archive cannot substantiate a claim.' : '票价、开放时间以最新公告为准。“暂无确切资料”表示本地档案不足以证实所问细节。'}
        </div>
      `;
    }

    function openQrModal() {
      const b = state.buildings.find((x) => x.id === state.selectedId) || state.buildings[0];
      if (!b) return;
      const isEn = state.lang === 'en';
      $('qrModalTitle').textContent = (isEn ? b.name.en : b.name.zh) + (isEn ? ' · Mobile Plaque QR' : ' · 扫码导览门牌');
      $('qrModalSub').textContent = isEn
        ? 'Scan to open the visitor audio & Q&A page for this site'
        : '手机扫码直达该栋老建筑移动语音导览页';
      $('qrModalImg').src = `./api/buildings/${encodeURIComponent(b.id)}/qrcode.svg?t=${Date.now()}`;
      $('qrModalOpenTour').href = `./tour.html?b=${encodeURIComponent(b.id)}&lang=${state.lang}`;
      $('qrModalOpenTour').textContent = isEn ? 'Open Mobile Tour' : '打开游客导览端';
      $('qrModalOpenCurator').textContent = isEn ? 'Curator Studio' : '进入策展后台';
      $('closeQrModalBtn').textContent = t().closeBtn;
      $('qrModalBackdrop').classList.add('open');
      $('qrModalBackdrop').setAttribute('aria-hidden', 'false');
    }

    function closeQrModal() {
      $('qrModalBackdrop').classList.remove('open');
      $('qrModalBackdrop').setAttribute('aria-hidden', 'true');
    }

    function applyLangUI() {
      const ui = t();
      document.documentElement.lang = state.lang === 'en' ? 'en' : 'zh-CN';
      $('brandTitle').textContent = ui.brandTitle;
      $('brandMeta').textContent = ui.brandMeta;
      $('navTourLink').textContent = ui.navTour;
      $('navCuratorLink').textContent = ui.navCurator;
      $('qrBtn').textContent = ui.qrBtn;
      $('sourcesBtnLabel').textContent = ui.sourcesBtn;
      $('mapSectionTitle').textContent = ui.mapSectionTitle;
      $('mapCaptionLeft').textContent = ui.mapCaptionLeft;
      $('mapCaptionRight').textContent = ui.mapCaptionRight;
      $('qaSectionTitle').textContent = ui.qaSectionTitle;
      $('guardBadge').innerHTML = ICON.verified + '<span>' + escapeHtml(ui.guardBadge) + '</span>';
      $('askInput').placeholder = ui.askPlaceholder;
      $('askInput').setAttribute('aria-label', state.lang === 'en' ? 'Ask a question' : '提问');
      $('askSubmitBtn').textContent = ui.askBtn;
      $('replayBtn').textContent = ui.replay;
      $('stopSpeechBtn').textContent = ui.stop;
      $('rateSelect').title = state.lang === 'en' ? 'Speech rate' : '语速';
      $('rateSelect').setAttribute('aria-label', $('rateSelect').title);
      $('rateSelect').disabled = !state.speech.supported;
      $('drawerTitle').textContent = ui.drawerTitle;
      $('drawerSubtitle').textContent = ui.drawerSubtitle;
      $('downloadSourcesBtn').textContent = ui.downloadBtn;
      $('closeSourcesBtn').textContent = ui.closeBtn;
      $('footLeft').textContent = ui.footLeft;
      $('footRight').textContent = ui.footRight;
      $('langZh').setAttribute('aria-pressed', String(state.lang === 'zh'));
      $('langEn').setAttribute('aria-pressed', String(state.lang === 'en'));

      renderFilters();
      renderMap();
      renderBuildingStrip();
      renderDossier();
      renderQuickPrompts();
      renderMessages();
      renderSourcesDrawer();
      updateSpeechUI();
    }

    async function init() {
      $('langZh').addEventListener('click', () => { state.lang = 'zh'; guide?.dialog.stop(); applyLangUI(); });
      $('langEn').addEventListener('click', () => { state.lang = 'en'; guide?.dialog.stop(); applyLangUI(); });
      $('openSourcesBtn').addEventListener('click', openSourcesDrawer);
      $('closeSourcesBtn').addEventListener('click', closeSourcesDrawer);
      $('drawerBackdrop').addEventListener('click', closeSourcesDrawer);
      $('qrBtn').addEventListener('click', openQrModal);
      $('closeQrModalBtn').addEventListener('click', closeQrModal);
      $('qrModalBackdrop').addEventListener('click', (e) => {
        if (e.target === $('qrModalBackdrop')) closeQrModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          closeSourcesDrawer();
          closeQrModal();
        }
      });

      $('pauseResumeBtn').addEventListener('click', togglePauseSpeech);
      $('stopSpeechBtn').addEventListener('click', stopSpeech);
      $('replayBtn').addEventListener('click', () => {
        if (state.speech.lastText) speakText(state.speech.lastText, state.speech.lastLang);
      });

      $('askForm').addEventListener('submit', (e) => {
        e.preventDefault();
        submitQuestion($('askInput').value);
      });

      $('rateSelect').addEventListener('change', () => {
        if (state.speech.speaking && !state.speech.paused) speakText(state.speech.lastText, state.speech.lastLang);
      });
      window.addEventListener('pagehide', stopSpeech);

      const res = await fetch('./api/buildings');
      const data = await res.json();
      state.buildings = data.buildings || [];
      if (state.buildings.length) state.selectedId = state.buildings[0].id;
      const params=new URLSearchParams(location.search);
      if(state.buildings.some(b=>b.id===params.get('b')))state.selectedId=params.get('b');
      if(params.get('lang')==='en')state.lang='en';
      state.speech.supported=Boolean(window.T04VoicePlayer)||state.speech.supported;
      bindGuide();
      applyLangUI();
    }

    init().catch(() => {
      $('chatStream').textContent = '档案暂时无法载入，请刷新重试。 / Archive unavailable. Please reload.';
      $('askSubmitBtn').disabled = true;
    });
