/* eyk.kr 이력 데이터 — 화면(격자 · 목록 · 상세)이 모두 이 한 곳을 읽는다.
   문구 · 링크 · 로고는 2026-11-19 판(ce36cf21) index.html 의 WORK 22행 그대로. 분류(cat) · 꼬리표(tags) · 기관(org) · 색(accent)만 새로 붙였다.
   logo = 그 이력의 로고(목록 · 상세 줄 앞) · badge = 로고가 없을 때의 머리글자 · org.img/mark = 기관 로고 · cover.kind 'brand' = 로고 + 아래 이름(11-30 사용자). */
window.EYK_DATA = (function () {
  var NOW = { ko: '현재', en: 'Now' };
  var PLAN = { ko: '참가 예정', en: 'Upcoming' };
  var LIVE = { ko: '진행중', en: 'In progress' };
  var C = {
    comp: { ko: '대회', en: 'Competition' }, prod: { ko: '서비스', en: 'Product' }, award: { ko: '수상', en: 'Award' },
    tool: { ko: '도구', en: 'Tool' }, intern: { ko: '인턴', en: 'Internship' }, cert: { ko: '자격', en: 'Certification' },
    prog: { ko: '프로그램', en: 'Program' }, res: { ko: '연구', en: 'Research' }, algo: { ko: '알고리즘', en: 'Algorithm' }
  };
  var SELF = { ko: '개인 연구', en: 'Independent' };

  var items = [
    {
      // 12-09 사용자 "이 프로젝트로 eyk.kr 에 추가" — 문구는 hts.hanflow.org 에 적힌 사실만(버전 0.1.1 · 2026.12.09 배포)
      id: 'hanflowhero', date: '2026.12', year: 2026,
      title: { ko: 'HANFLOWHERO', en: 'HANFLOWHERO' }, sub: { ko: 'Mac용 HTS', en: 'HTS for Mac' }, href: 'https://hts.hanflow.org/',
      logo: 'icons/hanflowhero.png', logoRound: true, org: { text: 'EY Labs', mark: 'icons/ey-mark.png' }, cat: C.prod, tags: ['fintech', 'mac'],
      accent: '#3d4ab8', cover: { kind: 'brand', logo: 'icons/hanflowhero.png', round: true, caption: 'HANFLOWHERO', bg: ['#07081c', '#3d4ab8'] },
      desc: { ko: '키움증권 REST API로 국내 주식(KRX · NXT)과 ETF · ETN을 거래하는 Mac용 HTS입니다. WTS의 기능 제한이나 화면 구성 제한 없이 거래할 수 있으며, Apple Silicon Mac(macOS 14 이상)에서 동작합니다.',
              en: 'A desktop trading system (HTS) for Mac that trades Korean stocks (KRX · NXT) and ETFs/ETNs through the Kiwoom Securities REST API, without the feature and layout limits of web trading systems. Runs on Apple Silicon Macs with macOS 14 or later.' },
      credits: [
        { k: { ko: '연동 API', en: 'APIs used' }, v: [
          { href: 'https://openapi.kiwoom.com/main/home', img: 'logos/api-kiwoom.png', w: 56, h: 18, alt: '키움증권', text: 'REST API' }] }
      ]
    },
    {
      id: 'swift-student-challenge', date: '2026.12 — 2027.02', year: 2026, status: PLAN,
      title: { ko: 'Swift Student Challenge', en: 'Swift Student Challenge' }, href: 'https://developer.apple.com/swift-student-challenge/',
      logo: 'logos/org-swift.svg', org: { text: 'Apple', mark: 'logos/org-apple.svg' }, cat: C.comp, tags: ['app', 'swift'],
      accent: '#f05138', cover: { kind: 'brand', logo: 'logos/org-swift.svg', caption: 'Swift Student Challenge', bg: ['#2a0d08', '#f05138'] },
      desc: { ko: 'Apple이 전 세계 학생을 대상으로 여는 앱 개발 대회입니다. Swift로 앱을 만들어 창의성과 개발 역량을 보여 줍니다. 2027년 2월 8일~28일 제출 기간에 맞춰 연말부터 준비해 참가할 예정입니다.',
              en: "Apple's app development challenge for students around the world, showcasing creativity and coding skills with an app built in Swift. Preparing from the end of 2026 for the February 8–28, 2027 submission window." },
      credits: [
        { k: { ko: '주최', en: 'Hosted by' }, v: [{ href: 'https://developer.apple.com/', img: 'logos/org-apple.svg', w: 18, h: 18, cls: 'is-mark', text: 'Apple' }] },
        { k: { ko: '언어', en: 'Language' }, v: [{ href: 'https://www.swift.org/', img: 'logos/org-swift.svg', w: 18, h: 18, cls: 'is-mark', text: 'Swift' }] }
      ]
    },
    {
      id: 'the-hack-startup-league', date: '2026.12', year: 2026, status: PLAN,
      title: { ko: 'THE HACK STARTUP LEAGUE', en: 'THE HACK STARTUP LEAGUE' }, sub: { ko: '전국 고교 창업 리그', en: 'National high-school league' },
      href: 'https://thehack.team/events/season/',
      badge: 'TH', org: { img: 'logos/org-thehack.png', w: 133, h: 14, text: 'THE HACK' }, cat: C.comp, tags: ['startup', 'pitch'],
      accent: '#d7ff3a', cover: { kind: 'brand', logo: 'logos/org-thehack.png', caption: { ko: '전국 고교 창업 리그', en: 'Startup League' }, bg: ['#0c0f02', '#d7ff3a'] },
      desc: { ko: '학교에서 찾은 문제를 제품으로 만들어 겨루는 고등학생 창업 리그입니다. 예선 · 지역 본선 · 결선 3라운드로 구성되며, 연말 결선에서는 전국 15팀이 투자자 앞에서 직접 발표합니다. 연말에 참가할 예정입니다.',
              en: 'A startup league where high-school students turn problems they find at school into products. Three rounds (qualifiers, regional finals, national final); at the year-end final, 15 teams pitch directly to investors. Joining at the end of 2026.' },
      credits: [
        { k: { ko: '주최', en: 'Hosted by' }, v: [{ href: 'https://thehack.team/events/', img: 'logos/org-thehack.png', w: 133, h: 14, cls: 'is-sm', alt: 'THE HACK' }] }
      ]
    },
    {
      id: 'ai-onieum-dream-challenge', date: '2026.11.24 — 2027.02.04', year: 2026, status: LIVE,
      title: { ko: 'AI 온이음 DREAM 챌린지', en: 'AI Onieum DREAM Challenge' }, sub: { ko: 'BAZE AI 경진대회', en: 'BAZE AI competition' },
      href: 'https://dream-challenge.baze.cloud/',
      logo: 'logos/org-baze.svg', org: { text: 'BAZE', mark: 'logos/org-baze.svg' }, cat: C.comp, tags: ['ai', 'agent'],
      accent: '#ff8680', cover: { kind: 'brand', logo: 'logos/cover-baze.png', caption: { ko: 'AI 온이음 DREAM 챌린지', en: 'DREAM Challenge' }, bg: ['#2a1210', '#ff8680'] },
      desc: { ko: '교육부와 한국장학재단이 주최하는 AI 경진대회입니다. AI 온이음 고등학생이 BAZE로 AI 에이전트(Track A) 또는 AI 웹앱(Track B)을 직접 만들어 주변과 사회의 문제를 해결합니다. 2026년 12월 31일 접수 마감에 맞춰 출품작을 준비하고 있습니다.',
              en: 'An AI competition hosted by the Ministry of Education and the Korea Student Aid Foundation. AI Onieum high-school students use BAZE to build an AI agent (Track A) or an AI web app (Track B) that solves problems around them and in society. Currently preparing an entry for the December 31, 2026 deadline.' },
      credits: [
        { k: { ko: '주최 · 주관', en: 'Hosted by' }, v: [
          { href: 'https://www.moe.go.kr/', img: 'logos/org-moe-white.svg', w: 47, h: 18, cls: 'is-lg', alt: '교육부' },
          { href: 'https://www.kosaf.go.kr/', img: 'logos/org-kosaf-white.png', w: 91, h: 18, alt: '한국장학재단' }] },
        { k: { ko: '운영', en: 'Operated by' }, v: [{ href: 'https://mindlogic.ai/', img: 'logos/org-mindlogic-white.svg', w: 49, h: 18, alt: '마인드로직' }] },
        { k: { ko: '플랫폼', en: 'Platform' }, v: [{ href: 'https://baze.co/', img: 'logos/org-baze.svg', w: 18, h: 18, cls: 'is-mark', text: 'BAZE' }] }
      ]
    },
    {
      id: 'catchs', date: { ko: '2026.11 — 현재', en: '2026.11 — Now' }, year: 2026, status: LIVE,
      title: { ko: 'Catchs', en: 'Catchs' }, sub: { ko: '토스 미니앱', en: 'Toss mini app' },
      logo: 'icons/catchs-c.png', logoRound: true, org: { img: 'logos/apps-in-toss.png', w: 118, h: 18, text: 'Apps in Toss' }, cat: C.prod, tags: ['ai', 'app'],
      accent: '#3182f6', cover: { kind: 'brand', logo: 'icons/catchs-c.png', round: true, caption: 'Catchs', bg: ['#04122b', '#3182f6'] },
      desc: { ko: '경찰청 LOST112 공공데이터와 AI 매칭 기술을 활용해 대중교통과 공공장소에서 잃어버린 물건을 실시간으로 찾아주는 토스 미니앱 서비스입니다.',
              en: "A Toss mini-app service that uses the Korean National Police Agency's LOST112 public data and AI matching to find items lost on public transport and in public places in real time." },
      credits: [
        { k: { ko: '플랫폼', en: 'Platform' }, v: [{ href: 'https://toss.im/apps-in-toss', img: 'logos/apps-in-toss.png', w: 118, h: 18, alt: 'Apps in Toss' }] },
        { k: { ko: '데이터', en: 'Data' }, v: [{ text: { ko: '경찰청 LOST112 공공데이터', en: 'KNPA LOST112 public data' } }] }
      ]
    },
    {
      id: 'daegu-local-ai-ground', date: { ko: '2026.11 — 현재', en: '2026.11 — Now' }, year: 2026,
      title: { ko: '지역문제 해결형 AI 활용 경진대회', en: 'Local Problem-Solving AI Competition' }, sub: { ko: '대구 로컬 AI그라운드', en: 'Daegu Local AI Ground' },
      href: 'https://www.dgucenter.or.kr/bbs/board.php?bo_table=notice&wr_id=744',
      badge: { ko: '대구', en: 'DG' }, org: { img: 'logos/org-daegu.png', w: 80, h: 18, text: '대구광역시' }, cat: C.comp, tags: ['ai', 'team'],
      accent: '#19b5a5', cover: { kind: 'brand', logo: 'logos/org-daegu.png', caption: { ko: '대구 로컬 AI그라운드', en: 'Daegu Local AI Ground' }, bg: ['#02201d', '#19b5a5'] },
      desc: { ko: '2026 창업도시 프로젝트 「대구 로컬 AI그라운드」. AI로 도시재생 · 교통 · 안전 · 환경 · 복지 등 지역 문제를 해결하는 아이디어와 서비스를 팀으로 기획 · 개발해 겨루는 대회에 참가하고 있습니다. 예선(2026.12) · 멘토링을 거쳐 2027년 1월 본선이 열립니다.',
              en: '2026 Startup City Project "Daegu Local AI Ground." Competing as a team to plan and build AI ideas and services that solve local problems such as urban regeneration, transport, safety, environment, and welfare. Qualifiers in December 2026 and mentoring lead to the final in January 2027.' },
      credits: [
        { k: { ko: '주최', en: 'Hosted by' }, v: [
          { href: 'https://www.daegu.go.kr/', img: 'logos/org-daegu.png', w: 80, h: 18, cls: 'is-lg', alt: '대구광역시' },
          { href: 'https://ccei.creativekorea.or.kr/daegu/', img: 'logos/org-daegu-cei.png', w: 92, h: 14, alt: '대구창조경제혁신센터' }] },
        { k: { ko: '주관', en: 'Organized by' }, v: [
          { href: 'https://dpi.re.kr/', img: 'logos/org-dpi.png', w: 85, h: 18, cls: 'is-lg', alt: '대구정책연구원' },
          { href: 'https://www.dgucenter.or.kr/', img: 'logos/org-dgucenter.png', w: 83, h: 22, cls: 'is-xl', alt: '대구광역시 창의도시재생지원센터' }] }
      ]
    },
    {
      id: 'yt-downloader', date: '2026.11', year: 2026,
      title: { ko: 'YT Downloader', en: 'YT Downloader' }, sub: { ko: '유튜브 영상 저장', en: 'YouTube' },
      href: 'https://github.com/e7yxi77/YTDownloader',
      logo: 'logos/org-youtube.svg', org: { text: 'GitHub', mark: 'logos/org-github.svg' }, cat: C.tool, tags: ['extension', 'video'],
      accent: '#ff0000', cover: { kind: 'brand', logo: 'logos/org-youtube.svg', caption: 'YT Downloader', bg: ['#2a0404', '#ff1a1a'] },
      desc: { ko: '지금 보고 있는 YouTube 영상을 원하는 화질의 파일로 저장하는 크롬 확장 프로그램입니다. 크롬 확장과 PC의 yt-dlp 도우미를 Native Messaging으로 연결해 4K 영상, MP3 · M4A 음원, 계정 권한이 필요한 멤버십 · Premium 콘텐츠를 지원합니다. 개인 소장용입니다.',
              en: 'A Chrome extension that saves the YouTube video you are watching at a chosen quality. It connects the extension to a local yt-dlp helper via Native Messaging, supporting 4K video, MP3 and M4A audio, and membership or Premium content available to your own account. For personal archiving only.' }
    },
    {
      id: 'nungil', date: '2026.10.31', year: 2026,
      title: { ko: '눈길', en: 'Nungil' }, href: 'https://nungil.the-hackathon-dreamers.axhub.page/',
      badge: { ko: '눈', en: 'N' }, org: { text: { ko: 'THE해커톤', en: 'THE Hackathon' }, mark: 'logos/lud-dynamics.png' }, cat: C.prod, tags: ['ai', 'extension'], star: true,
      accent: '#9b7bff', cover: { kind: 'type', bg: ['#120a2e', '#9b7bff'], word: { ko: '눈길', en: 'NUNGIL' }, big: true },
      desc: { ko: '손을 쓰지 않고 눈과 목소리만으로 이용하는, 몸이 불편한 사람을 위한 완전히 새로운 인터넷 브라우징 경험입니다. 시선과 머리 움직임, 목소리, AI로 브라우저를 제어하는 크롬 확장 프로그램입니다.',
              en: 'A completely new way to browse the internet for people with physical disabilities, using only the eyes and voice, without hands. A Chrome extension controlled by gaze, head movement, voice, and AI.' },
      award: { ko: 'THE 해커톤: DREAMERS #1등 우승작', en: 'THE Hackathon: DREAMERS #1 winning project' },
      note: { ko: '이 프로젝트는 OpenAI, (주)루드다이나믹스, (주)조코딩에이엑스파트너스의 지원을 받았습니다.', en: 'This project was supported by OpenAI, Lud Dynamics Inc., and Jocoding AX Partners Inc.' },
      sup: [
        { img: 'logos/openai.svg', w: 20, h: 20, text: 'OpenAI' },
        { img: 'logos/lud-dynamics.png', w: 20, h: 20, href: 'https://www.lud.works/me', text: { ko: '(주)루드다이나믹스', en: 'Lud Dynamics Inc.' } },
        { img: 'logos/jocoding-ax.svg', w: 26, h: 18, href: 'https://axhub.ai/', text: { ko: '(주)조코딩에이엑스파트너스', en: 'Jocoding AX Partners Inc.' } }
      ]
    },
    {
      id: 'the-hackathon-dreamers', date: '2026.10.31', year: 2026,
      title: { ko: 'THE해커톤 : DREAMERS', en: 'THE해커톤 : DREAMERS' }, href: 'https://www.lud.works/events/the-hackathon-dreamers-2026',
      logo: 'logos/lud-dynamics.png', org: { img: 'logos/sup-lud-works.png', w: 132, h: 14, text: 'Lud Works' }, cat: C.award, tags: ['1st', 'ai'], star: true,
      // 12-01 사용자 "눈길이 왜 두 개야? 하나는 해커톤이잖아" → 눈길 표지와 겹치지 않게 대회 표지로(로고 + 아래 이름 규칙)
      accent: '#ffc83d', cover: { kind: 'brand', logo: 'logos/lud-dynamics.png', caption: { ko: 'THE해커톤 : DREAMERS', en: 'THE Hackathon: DREAMERS' }, bg: ['#231a02', '#ffc83d'] },
      desc: { ko: '코딩과 AI 비즈니스 아이디어로 일상의 불편을 해결하는 대회에서 눈길로 <b>1등 우승</b>했습니다.',
              en: 'Won <b>1st place</b> with Nungil at a competition for solving everyday problems with code and AI business ideas.' },
      credits: [
        { k: { ko: '후원', en: 'Supported by' }, v: [
          { href: 'https://geekble.com/', img: 'logos/sup-geekble.png', w: 86, h: 18, alt: 'Geekble' },
          { href: 'https://lud.kr/', img: 'logos/sup-lud-dynamics.png', w: 130, h: 18, alt: 'Lud Dynamics' },
          { href: 'https://www.lud.works/me', img: 'logos/sup-lud-works.png', w: 132, h: 14, cls: 'is-sm', alt: 'Lud Works' }] },
        { k: { ko: 'SPEAKER', en: 'SPEAKER' }, list: true, v: [
          { href: 'https://alephlab.ai/ko', img: 'logos/sup-aleph.png', w: 14, h: 18, linkText: 'AlephLab', text: { ko: '한관엽 대표 (YC 25)', en: '한관엽, CEO (YC 25)' } },
          { href: 'https://www.kaist.ac.kr/kr/', img: 'logos/sup-kaist.png', w: 63, h: 18, alt: 'KAIST', text: { ko: '전 총학생회장', en: 'Former Student Body President' } },
          { href: 'https://toss.im/', img: 'logos/sup-toss.png', w: 59, h: 18, alt: 'Toss', text: { ko: '최영빈 님 · 최연소 Toss PO', en: "최영빈 · Toss's youngest PO" } },
          { href: 'https://geekble.com/', img: 'logos/sup-geekble.png', w: 86, h: 18, alt: 'Geekble' }] }
      ]
    },
    {
      id: 'krswing-summarizer', date: '2026.08', year: 2026,
      title: { ko: 'KRSWING Summarizer', en: 'KRSWING Summarizer' }, href: 'https://chromewebstore.google.com/detail/krswing-summarizer/pjfifdklibolhdfmcnpmfjmikimbobok',
      logo: 'icons/krswing-k.png', org: { text: 'Chrome Web Store', mark: 'logos/org-chromewebstore.svg' }, cat: C.prod, tags: ['ai', 'extension'],
      accent: '#ff5a4e', cover: { kind: 'brand', logo: 'icons/krswing-k.png', caption: 'KRSWING Summarizer', bg: ['#260806', '#ff5a4e'] },
      desc: { ko: '유튜브 영상과 웹 글을 본인의 Gemini, OpenAI, ChatGPT 계정으로 요약하고 이어서 질문할 수 있는 크롬 확장 프로그램입니다. 크롬 웹 스토어에서 이용할 수 있습니다.',
              en: 'A Chrome extension that summarizes YouTube videos and articles with your own Gemini, OpenAI, or ChatGPT account and lets you ask follow-up questions. Available on the Chrome Web Store.' },
      links: [{ text: 'GitHub', href: 'https://github.com/e7yxi77/KrSwingSummarizer_ChromeExtension' }]
    },
    {
      id: 'videocliper', date: '2026.08', year: 2026,
      title: { ko: 'VideoCliper', en: 'VideoCliper' }, sub: { ko: '네이버 프리미엄 영상 저장', en: 'Naver Premium' },
      href: 'https://github.com/e7yxi77/NaverPremiumContentsVideoCliper_ChromeExtension',
      logo: 'logos/org-naver.svg', org: { text: 'GitHub', mark: 'logos/org-github.svg' }, cat: C.tool, tags: ['extension', 'video'],
      accent: '#03c75a', cover: { kind: 'brand', logo: 'logos/cover-naver.svg', caption: 'VideoCliper', bg: ['#012614', '#03c75a'] },
      desc: { ko: '네이버 프리미엄콘텐츠 구독 영상을 원하는 화질의 MP4 파일로 저장하는 크롬 확장 프로그램입니다. 여러 구간을 병렬로 받아 다운로드 속도를 높였습니다. 본인이 구독 중인 콘텐츠의 개인 소장용입니다.',
              en: 'A Chrome extension that saves subscribed Naver Premium Contents videos as MP4 at a chosen quality, using parallel range requests for faster downloads. For personal archiving of content you subscribe to.' }
    },
    {
      id: 'bwki', date: '2026.06.23 — 2026.10.05', year: 2026,
      title: { ko: 'BWKI (독일 AI 사업 대회)', en: 'BWKI (German AI Competition)' }, href: 'https://www.bw-ki.de/',
      logo: 'logos/bwki-mark-white.png', org: { text: 'BWKI', mark: 'logos/bwki-mark-white.png' }, cat: C.comp, tags: ['ai', 'germany'],
      accent: '#2f6bff', cover: { kind: 'brand', logo: 'logos/cover-bwki-white.png', caption: { ko: '독일 AI 사업 대회', en: 'German AI Competition' }, bg: ['#050d2b', '#2f6bff'] },
      desc: { ko: '독일 연방 AI 경진대회(Bundeswettbewerb Künstliche Intelligenz)에 참가해 AI 활용 서비스를 개발했습니다.',
              en: 'Developed an AI-powered service for the German national AI competition (Bundeswettbewerb Künstliche Intelligenz).' },
      partners: { img: 'logos/bwki-partners.png', w: 500, h: 93, alt: 'Empfohlen von: Kultusministerkonferenz. Mitglied bei: Arbeitsgemeinschaft bundesweiter Jugendwettbewerbe.' }
    },
    {
      id: 'dssi-dashboard', date: '2026.03 — 2026.11', year: 2026,
      title: { ko: 'DSSI DASHBOARD', en: 'DSSI DASHBOARD' }, sub: { ko: '(구) NOEVA', en: 'formerly NOEVA' }, href: 'https://dssi.kr',
      logo: 'logos/cover-dssi.png', org: { text: { ko: '서울독일학교', en: 'German School Seoul' } }, cat: C.prod, tags: ['web', 'school'],
      accent: '#f2f2f2', cover: { kind: 'brand', logo: 'logos/cover-dssi.png', caption: 'DSSI DASHBOARD', bg: ['#151515', '#f2f2f2'] },
      desc: { ko: '학교 구성원이 주요 정보를 한곳에서 확인하는 통합 대시보드. 서울독일학교 정식 출시 서비스입니다.',
              en: 'A unified dashboard where the school community finds essential information in one place. Officially launched at the German School Seoul.' }
    },
    {
      id: 'hanflow', date: { ko: '2026.01 — 현재', en: '2026.01 — Now' }, year: 2026,
      title: { ko: 'HANFLOW', en: 'HANFLOW' }, sub: { ko: '한플로우', en: '한플로우' }, href: 'https://about.hanflow.org/',
      logo: 'logos/cover-hanflow.png', org: { text: 'EY Labs', mark: 'icons/ey-mark.png' }, cat: C.prod, tags: ['fintech', 'ai'],
      accent: '#ff7a45', cover: { kind: 'brand', logo: 'logos/cover-hanflow.png', caption: 'HANFLOW', bg: ['#2a0e03', '#ff7a45'] },
      desc: { ko: '실시간 지수, 수급 동향, 당일 주도주, AI 시황 요약을 한 화면에 모은 단타 매매 통합 대시보드입니다.',
              en: 'An integrated day trading dashboard that brings live indices, market flows, leading stocks, and AI market summaries onto one screen.' },
      credits: [
        { k: { ko: '연동 API', en: 'APIs used' }, v: [
          { href: 'https://openapi.kiwoom.com/main/home', img: 'logos/api-kiwoom.png', w: 56, h: 18, alt: '키움증권', text: 'REST API' },
          { href: 'https://apiportal.koreainvestment.com/', img: 'logos/api-kis.png', w: 108, h: 18, alt: '한국투자증권', text: 'REST API' }] }
      ]
    },
    {
      id: 'hanflow-derivative', date: { ko: '2026.01 — 현재', en: '2026.01 — Now' }, year: 2026,
      title: { ko: 'HANFLOW', en: 'HANFLOW' }, sub: { ko: '파생', en: 'Derivative' },
      logo: 'logos/cover-hanflow.png', org: { text: 'EY Labs', mark: 'icons/ey-mark.png' }, cat: C.algo, tags: ['trading', 'automation'],
      accent: '#e8331c', cover: { kind: 'brand', logo: 'logos/cover-hanflow.png', caption: { ko: 'HANFLOW 파생', en: 'HANFLOW Derivative' }, bg: ['#2a0603', '#e8331c'] },
      desc: { ko: '프로그램 자동매매로 한달 최대 60% 수익 달성', en: 'Program-driven automated trading, reaching up to a 60% return in a month' },
      // 12-08 사용자 "링크 3개랑 로고" — 로고는 링크 줄에만(질문 창 답) · 월급쟁이 단타꾼 주소는 아직 안 옴(받으면 href 넣기)
      credits: [
        { k: { ko: '채널', en: 'Channels' }, list: true, v: [
          { img: 'logos/ch-dantakkun.png', w: 24, h: 24, cls: 'is-xl', alt: '', linkText: '월급쟁이 단타꾼' },
          { href: 'https://contents.premium.naver.com/smstockstudy/smstockstudy0', img: 'logos/org-naver.svg', w: 18, h: 18, cls: 'is-mark', alt: '', linkText: '주식 트레이딩 스쿨' },
          { href: 'https://contents.premium.naver.com/smstockstudy/1028', img: 'logos/org-naver.svg', w: 18, h: 18, cls: 'is-mark', alt: '', linkText: '수급단타왕x만쥬 주식스터디' }] }
      ]
    },
    {
      id: 'koryo-credit-information', date: '2025.12 — 2026.01', year: 2025,
      title: { ko: '(주)고려신용정보', en: 'Koryo Credit Information Co., Ltd.' }, href: 'https://koreaci.co.kr/2026/ko/index.php',
      logo: 'icons/koreaci.png', org: { text: { ko: '고려신용정보', en: 'Koryo Credit' }, mark: 'icons/koreaci.png' }, cat: C.intern, tags: ['kosdaq', 'digital'],
      accent: '#4f7cff', cover: { kind: 'brand', logo: 'logos/cover-koreaci-white.png', caption: { ko: '디지털혁신단 인턴', en: 'Digital Innovation Team' }, bg: ['#07122e', '#4f7cff'] },
      desc: { ko: '코스닥 상장사이자 대한민국 1위 채권추심 기업인 고려신용정보의 디지털혁신단에서 인턴으로 근무하며 실무를 경험했습니다.',
              en: "Interned at the Digital Innovation Team of Koryo Credit Information, a KOSDAQ-listed company and Korea's No. 1 debt collection firm, gaining hands-on industry experience." }
    },
    {
      id: 'hacking-security-specialist', date: '2025.09.18', year: 2025,
      title: { ko: '해킹보안전문가 (민간)', en: 'Hacking Security Specialist' },
      // 12-02 사용자 "한국자격증협회 로고로 · 사이트로 이거" — 링크는 광고 추적 꼬리(utm · gclid 등)를 뗀 과정 안내 주소 · 로고는 협회 공식 마크(남색 반쪽 → 흰색)
      href: 'https://korea-kca.com/home/curriculum/info.php?item=606',
      logo: 'logos/org-kca.png', org: { text: { ko: '한국자격증협회', en: 'KCA' }, mark: 'logos/org-kca.png' }, cat: C.cert, tags: ['security'],
      accent: '#2d5bd2', cover: { kind: 'brand', logo: 'logos/org-kca.png', caption: { ko: '해킹보안전문가', en: 'Hacking Security Specialist' }, bg: ['#020a1e', '#2d5bd2'] },
      desc: { ko: '해킹·보안 분야 민간 자격증을 취득했습니다.', en: 'Earned a private certification in hacking and security.' }
    },
    {
      id: 'sisv', date: '2025.06 — 2025.08', year: 2025,
      title: { ko: 'SISV 체험', en: 'SISV Program' },
      badge: 'S', org: { text: 'SISV' }, cat: C.prog, tags: ['security', 'hands-on'],
      accent: '#7cd4ff', cover: { kind: 'type', bg: ['#04202e', '#7cd4ff'], word: 'SISV' },
      desc: { ko: '사이버보안의 주요 분야를 실습 중심으로 익힌 보안 체험 프로그램입니다.', en: 'A hands-on program covering key areas of cybersecurity.' }
    },
    {
      id: 'docker-escape-lab', date: '2025.02', year: 2025,
      title: { ko: 'Docker 컨테이너 탈출 실습 랩', en: 'Docker Escape & Container Breakout Lab' },
      badge: '~/', org: { text: SELF, mark: 'icons/ey-mark.png' }, cat: C.res, tags: ['security', 'container'],
      accent: '#2496ed', cover: { kind: 'mono', bg: ['#031a2b', '#2496ed'], word: 'ESCAPE' },
      desc: { ko: '컨테이너 격리 구조와 탈출 조건을 재현하고 학습할 수 있는 실습 환경을 구축했습니다.', en: 'Built a lab to study container isolation and reproduce breakout conditions.' }
    },
    {
      id: 'suid-sgid-research', date: '2025.01', year: 2025,
      title: { ko: 'SUID/SGID 권한 오설정 연구', en: 'SUID/SGID Misconfiguration Research' },
      badge: '~/', org: { text: SELF, mark: 'icons/ey-mark.png' }, cat: C.res, tags: ['security', 'linux'],
      accent: '#ffb000', cover: { kind: 'mono', bg: ['#261a00', '#ffb000'], word: 'SUID' },
      desc: { ko: '권한 오설정이 보안에 미치는 영향을 분석하고 재현했습니다.', en: 'Analyzed and reproduced the security impact of permission misconfigurations.' }
    },
    {
      id: 'linux-privesc-lab', date: '2024.12', year: 2024,
      title: { ko: '리눅스 권한 상승 실습 랩', en: 'Linux Privilege Escalation Lab' },
      badge: '~/', org: { text: SELF, mark: 'icons/ey-mark.png' }, cat: C.res, tags: ['security', 'linux'],
      accent: '#ffd84d', cover: { kind: 'mono', bg: ['#262000', '#ffd84d'], word: 'ROOT' },
      desc: { ko: '권한 상승 기법을 체계적으로 학습하는 실습 환경을 구축하고 분석했습니다.', en: 'Built and analyzed a structured lab for privilege escalation techniques.' }
    },
    {
      id: 'graphql-security-toolkit', date: '2024.11', year: 2024,
      title: { ko: 'GraphQL 보안 점검 도구', en: 'GraphQL Security Testing Toolkit' },
      badge: '~/', org: { text: SELF, mark: 'icons/ey-mark.png' }, cat: C.tool, tags: ['security', 'api'],
      accent: '#e10098', cover: { kind: 'mono', bg: ['#26001a', '#e10098'], word: 'QUERY' },
      desc: { ko: 'GraphQL API의 보안 점검 절차를 효율화하는 테스트 도구를 개발했습니다.', en: 'Developed a testing tool that streamlines security assessment for GraphQL APIs.' }
    },
    {
      id: 'prototype-pollution-research', date: '2024.10', year: 2024,
      title: { ko: '프로토타입 오염 취약점 연구', en: 'Prototype Pollution Exploitation Research' },
      badge: '~/', org: { text: SELF, mark: 'icons/ey-mark.png' }, cat: C.res, tags: ['security', 'javascript'],
      accent: '#f7df1e', cover: { kind: 'mono', bg: ['#262200', '#f7df1e'], word: '__proto__' },
      desc: { ko: 'JavaScript 프로토타입 오염의 발생 조건과 악용 가능성을 분석했습니다.', en: 'Analyzed the conditions and impact of JavaScript prototype pollution.' }
    },
    {
      id: 'web-cache-poisoning', date: '2024.09', year: 2024,
      title: { ko: '웹 캐시 포이즈닝 연구 및 PoC', en: 'Web Cache Poisoning Research & PoC' },
      badge: '~/', org: { text: SELF, mark: 'icons/ey-mark.png' }, cat: C.res, tags: ['security', 'web'],
      accent: '#a3a3ff', cover: { kind: 'mono', bg: ['#0f0f2e', '#a3a3ff'], word: 'CACHE' },
      desc: { ko: 'HTTP 캐시 동작을 분석하고 취약 조건을 재현하는 개념 증명을 만들었습니다.', en: 'Built a proof of concept reproducing vulnerable conditions in HTTP cache behavior.' }
    },
    {
      id: 'pentest-toolkit', date: '2022.04 — 2022.05', year: 2022,
      title: { ko: '모의해킹 툴킷', en: 'Pentest Toolkit' }, href: 'tools.html', internal: true,
      logo: 'icons/ey-mark.png', org: { text: 'EYK', mark: 'icons/ey-mark.png' }, cat: C.tool, tags: ['security', 'education'],
      accent: '#ffffff', cover: { kind: 'brand', logo: 'icons/ey-mark.png', caption: { ko: '모의해킹 툴킷', en: 'Pentest Toolkit' }, bg: ['#111111', '#ffffff'] },
      desc: { ko: '보안 원리와 모의해킹 절차 학습을 위해 파트너와 공동 개발한 교육·연구용 도구입니다. 승인된 환경에서만 사용할 수 있습니다.',
              en: 'An educational and research tool co-developed with a partner to study security principles and penetration testing. For authorized environments only.' }
    }
  ];

  return { items: items, NOW: NOW, LIVE: LIVE, PLAN: PLAN };
})();
