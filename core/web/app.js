// The panel: a list of open-x workspaces, and the one opened, framed.
// Served inline in index.html (a classic script, wrapped so nothing leaks to window).
// Built with createElement and textContent only (no innerHTML): paths and names come from disk.
(() => {

/**
 * The page's language, from the host's (VS Code's display language, or the browser's):
 * 繁體中文, 简体中文, 日本語, 한국어 or English. A bare `zh` reads as Traditional.
 */
function pickLocale(tag) {
  const t = String(tag || '').toLowerCase();
  if (/^zh-(cn|sg|hans)/.test(t)) return 'zh-CN';
  if (t.startsWith('zh')) return 'zh-TW';
  if (t.startsWith('ja')) return 'ja';
  if (t.startsWith('ko')) return 'ko';
  return 'en';
}
// `lang=`: the host's choice (VS Code's costaffWorkspace.language), else the host's own language.
const LOCALE = pickLocale(new URLSearchParams(location.search).get('lang') || navigator.language);
/** The system's file manager, by name, for "Reveal in …". */
const os = /Windows/i.test(navigator.userAgent) ? 'win' : /Mac/i.test(navigator.userAgent) ? 'mac' : 'linux';
const I18N = {
  'zh-TW': {
      add: '加入', search: '搜尋，或貼上資料夾路徑', searchShort: '搜尋', menu: '更多選項', none: '還沒有工作區', noMatch: '沒有符合的工作區',
      all: '全部', running: '執行中', inProject: '目前專案', kinds: { 'open-doc': '文件', 'open-dashboard': '儀表板', 'open-slide': '簡報', 'open-spreadsheet': '試算表', 'open-design-frame': '設計稿' },
      importing: { menu: '匯入 Word 檔…', busy: '正在匯入 {name}…', done: '已匯入', doneWarn: '已匯入，{n} 項 Word 內容無法保留', failed: '匯入失敗，查看紀錄了解原因', drop: '放開即匯入成文件' },
      items: { show: '顯示內容', hide: '收起內容', none: '還沒有內容', all: '顯示全部 {n} 個', updated: '剛剛更新', updates: '{n} 個更新' },
      newWorkspace: '新增工作區', collapseAll: '全部收合',
      views: { time: '依時間', folders: '依資料夾' },
      groups: { running: '執行中', today: '今天', week: '本週', month: '本月', older: '更早' },
      start: '建立第一個工作區', askAgent: '或請你的 agent', agentPrompt: '用 open-spreadsheet 建立一個試算表工作區，做一份這個月的預算', addFolder: '加入既有資料夾', byHand: '用指令建立', copy: '複製', copied: '已複製',
      install: '安裝套件', installing: (m) => `${m} install 執行中…`, installFailed: '安裝沒有完成',
      manage: {rename: "重新命名…", renameTitle: "重新命名工作區", renameLabel: "新的資料夾名稱", trash: "移到垃圾桶…", trashTitle: "要把「{name}」移到垃圾桶嗎？", trashBody: "整個資料夾會移到垃圾桶，之後可以從垃圾桶還原。", ok: "確定", cancel: "取消", renamed: "已重新命名", trashed: "已移到垃圾桶"},
      more: '更多動作', open: '打開', openFolder: '在 VS Code 開啟資料夾', copyPath: '複製資料夾路徑', pathCopied: '已複製路徑', reveal: { mac: '在 Finder 顯示', win: '在檔案總管顯示', linux: '在檔案管理員顯示' }[os], stopServer: '停止伺服器', showLog: '查看紀錄', removeFromList: '從清單移除', close: '關閉', noLog: '還沒有輸出',
      newVersion: (v) => `有新版 ${v}`, updateTo: (name, from, to) => `把 ${name} 從 ${from} 更新到 ${to}`, updating: (name, to) => `更新 ${name} 到 ${to}…`, updateFailed: '更新沒有完成',
      back: '返回', zoomIn: '放大', zoomOut: '縮小', zoomReset: '恢復 100%', reload: '重新整理', external: '在瀏覽器開啟', remove: '移除', starting: '啟動中…', retry: '再試一次',
      errors: {
        no_trash: "這台電腦無法移到垃圾桶，請在檔案總管刪除",
        bad_path: '請輸入完整路徑', missing: '找不到這個資料夾', not_workspace: '這不是 open-x 工作區',
        not_installed: '這個工作區還沒安裝套件', failed: '伺服器沒有啟動', not_listed: '找不到這個工作區',
        no_package_manager: '找不到 pnpm 或 npm：請先安裝 Node.js',
        no_node: '找不到 Node.js：請先安裝', exists: '這個名稱已經用過了，換一個吧', bad_name: '名稱只能用英文字母、數字、- 和 _',
      },
      setup: {
        welcome: '歡迎使用 CoStaff Workspace', lede: '文件、簡報、試算表交給 AI 同事做，你在旁邊即時看、隨時改。',
        promise: '約 3 分鐘・免費・不用帳號・檔案只在你的電腦',
        begin: '開始設定', skip: '我已經有工作區了', step: (n) => `第 ${n} 步，共 3 步`, next: '下一步', back: '上一步',
        checkTitle: '檢查你的電腦', checkLede: '工作區需要一個叫 Node.js 的免費工具才能執行。', checking: '檢查中…',
        nodeOk: (v) => `已經有 Node.js ${v}`, nodeMissing: '還沒有安裝 Node.js', nodeHow: '下載後打開安裝檔，一路按「繼續」就好。裝好再回來按「再檢查一次」。',
        download: '下載 Node.js', recheck: '再檢查一次',
        kindTitle: '你想先做什麼？', kindLede: '先選一種，之後隨時可以再加。',
        about: { 'open-doc': '報告、企劃書，排成 A4，可以存成 PDF', 'open-dashboard': '把資料變成圖表和數字看板', 'open-slide': '一頁一頁的投影片，可以直接上台', 'open-spreadsheet': '像 Excel 的表格，有公式', 'open-design-frame': '網頁和 App 的畫面設計' },
        placeTitle: '要放在哪裡？', placeLede: '會在這裡建立一個新資料夾，裡面就是你的工作區。',
        name: '名稱', where: '位置', change: '更改', willCreate: '會建立', create: '建立',
        inProject: '在目前開啟的專案裡，旁邊的 AI agent 也看得到。',
        making: '正在建立你的工作區', makingLede: '第一次大約需要 1 到 3 分鐘，請不要關掉這個視窗。',
        steps: { init: '下載範本', install: '安裝需要的套件', done: '完成' }, details: '顯示過程', failed: '沒有建立成功', tryAgain: '再試一次',
        readyTitle: '準備好了！', readyLede: (kind) => `你的第一個${kind}工作區已經建立好了。`,
        tryPrompt: '接下來，把這句話貼給旁邊的 AI agent 試試看：',
        prompts: { 'open-doc': (n) => `在 ${n} 寫一份兩頁的公司簡介`, 'open-dashboard': (n) => `在 ${n} 用範例資料做一個業績儀表板`, 'open-slide': (n) => `在 ${n} 做一份 5 頁的產品介紹簡報`, 'open-spreadsheet': (n) => `在 ${n} 做一份這個月的家庭預算表`, 'open-design-frame': (n) => `在 ${n} 設計一個咖啡店的首頁` },
        openFolderLede: '這個資料夾還沒在編輯器裡打開，AI agent 會看不到。', openFolder: '打開資料夾並開始使用', start: '開始使用', later: '先不用，直接開始',
      },
  },
  'zh-CN': {
      add: '添加', search: '搜索，或粘贴文件夹路径', searchShort: '搜索', menu: '更多选项', none: '还没有工作区', noMatch: '没有匹配的工作区',
      all: '全部', running: '运行中', inProject: '当前项目', kinds: { 'open-doc': '文档', 'open-dashboard': '仪表板', 'open-slide': '幻灯片', 'open-spreadsheet': '表格', 'open-design-frame': '设计稿' },
      importing: { menu: '导入 Word 文件…', busy: '正在导入 {name}…', done: '已导入', doneWarn: '已导入，{n} 项 Word 内容无法保留', failed: '导入失败，查看日志了解原因', drop: '松开即导入为文档' },
      items: { show: '显示内容', hide: '收起内容', none: '还没有内容', all: '显示全部 {n} 个', updated: '刚刚更新', updates: '{n} 个更新' },
      newWorkspace: '新建工作区', collapseAll: '全部折叠',
      views: { time: '按时间', folders: '按文件夹' },
      groups: { running: '运行中', today: '今天', week: '本周', month: '本月', older: '更早' },
      start: '创建第一个工作区', askAgent: '或让你的 agent 来做', agentPrompt: '用 open-spreadsheet 创建一个表格工作区，做一份这个月的预算', addFolder: '添加已有文件夹', byHand: '用命令创建', copy: '复制', copied: '已复制',
      install: '安装依赖', installing: (m) => `正在运行 ${m} install…`, installFailed: '安装没有完成',
      manage: {rename: "重命名…", renameTitle: "重命名工作区", renameLabel: "新的文件夹名称", trash: "移到废纸篓…", trashTitle: "要把“{name}”移到废纸篓吗？", trashBody: "整个文件夹会移到废纸篓，之后可以从废纸篓还原。", ok: "确定", cancel: "取消", renamed: "已重命名", trashed: "已移到废纸篓"},
      more: '更多操作', open: '打开', openFolder: '在 VS Code 中打开文件夹', copyPath: '复制文件夹路径', pathCopied: '已复制路径', reveal: { mac: '在访达中显示', win: '在文件资源管理器中显示', linux: '在文件管理器中显示' }[os], stopServer: '停止服务器', showLog: '查看日志', removeFromList: '从列表中移除', close: '关闭', noLog: '还没有输出',
      newVersion: (v) => `有新版本 ${v}`, updateTo: (name, from, to) => `把 ${name} 从 ${from} 更新到 ${to}`, updating: (name, to) => `正在更新 ${name} 到 ${to}…`, updateFailed: '更新没有完成',
      back: '返回', zoomIn: '放大', zoomOut: '缩小', zoomReset: '恢复 100%', reload: '刷新', external: '在浏览器中打开', remove: '移除', starting: '启动中…', retry: '重试',
      errors: {
        no_trash: "这台电脑无法移到废纸篓，请在文件管理器中删除",
        bad_path: '请输入完整路径', missing: '找不到这个文件夹', not_workspace: '这不是 open-x 工作区',
        not_installed: '这个工作区还没有安装依赖', failed: '服务器没有启动', not_listed: '找不到这个工作区',
        no_package_manager: '找不到 pnpm 或 npm：请先安装 Node.js',
        no_node: '找不到 Node.js：请先安装', exists: '这个名称已被使用，请换一个', bad_name: '名称只能使用英文字母、数字、- 和 _',
      },
      setup: {
        welcome: '欢迎使用 CoStaff Workspace', lede: '文档、幻灯片、表格交给 AI 同事来做，你在旁边实时查看、随时修改。',
        promise: '约 3 分钟・免费・无需账号・文件只保存在你的电脑上',
        begin: '开始设置', skip: '我已经有工作区了', step: (n) => `第 ${n} 步，共 3 步`, next: '下一步', back: '上一步',
        checkTitle: '检查你的电脑', checkLede: '工作区需要一个名为 Node.js 的免费工具才能运行。', checking: '检查中…',
        nodeOk: (v) => `已安装 Node.js ${v}`, nodeMissing: '还没有安装 Node.js', nodeHow: '下载后打开安装程序，一路点击“继续”即可。装好后回来点击“再检查一次”。',
        download: '下载 Node.js', recheck: '再检查一次',
        kindTitle: '你想先做什么？', kindLede: '先选一种，之后随时可以再添加。',
        about: { 'open-doc': '报告、策划书，排成 A4，可以导出 PDF', 'open-dashboard': '把数据变成图表和数字看板', 'open-slide': '一页一页的幻灯片，可以直接演示', 'open-spreadsheet': '像 Excel 一样的表格，支持公式', 'open-design-frame': '网页和 App 的界面设计' },
        placeTitle: '要放在哪里？', placeLede: '会在这里新建一个文件夹，里面就是你的工作区。',
        name: '名称', where: '位置', change: '更改', willCreate: '将创建', create: '创建',
        inProject: '在当前打开的项目里，旁边的 AI agent 也能看到。',
        making: '正在创建你的工作区', makingLede: '第一次大约需要 1 到 3 分钟，请不要关闭这个窗口。',
        steps: { init: '下载模板', install: '安装所需依赖', done: '完成' }, details: '显示过程', failed: '没有创建成功', tryAgain: '重试',
        readyTitle: '准备好了！', readyLede: (kind) => `你的第一个${kind}工作区已经创建好了。`,
        tryPrompt: '接下来，把这句话粘贴给旁边的 AI agent 试试：',
        prompts: { 'open-doc': (n) => `在 ${n} 里写一份两页的公司简介`, 'open-dashboard': (n) => `在 ${n} 里用示例数据做一个业绩仪表板`, 'open-slide': (n) => `在 ${n} 里做一份 5 页的产品介绍幻灯片`, 'open-spreadsheet': (n) => `在 ${n} 里做一份这个月的家庭预算表`, 'open-design-frame': (n) => `在 ${n} 里设计一个咖啡店的首页` },
        openFolderLede: '这个文件夹还没在编辑器中打开，AI agent 会看不到它。', openFolder: '打开文件夹并开始使用', start: '开始使用', later: '先不用，直接开始',
      },
  },
  ja: {
      add: '追加', search: '検索、またはフォルダーのパスを貼り付け', searchShort: '検索', menu: 'その他のオプション', none: 'ワークスペースはまだありません', noMatch: '一致するワークスペースはありません',
      all: 'すべて', running: '実行中', inProject: 'このプロジェクト', kinds: { 'open-doc': 'ドキュメント', 'open-dashboard': 'ダッシュボード', 'open-slide': 'スライド', 'open-spreadsheet': 'シート', 'open-design-frame': 'デザイン' },
      importing: { menu: 'Word ファイルを取り込む…', busy: '{name} を取り込み中…', done: '取り込みました', doneWarn: '取り込みました（Word の {n} 項目は保持できません）', failed: '取り込みに失敗しました。ログを確認してください', drop: 'ドロップしてドキュメントに取り込む' },
      items: { show: '中身を表示', hide: '中身を隠す', none: 'まだ何もありません', all: 'すべて表示（{n} 件）', updated: '更新あり', updates: '{n} 件の更新' },
      newWorkspace: 'ワークスペースを新規作成', collapseAll: 'すべて折りたたむ',
      views: { time: '日付順', folders: 'フォルダ別' },
      groups: { running: '実行中', today: '今日', week: '今週', month: '今月', older: 'それ以前' },
      start: '最初のワークスペースを作成', askAgent: 'またはエージェントに頼む', agentPrompt: 'open-spreadsheet で今月の予算表のワークスペースを作って', addFolder: '既存のフォルダーを追加', byHand: 'コマンドで作成', copy: 'コピー', copied: 'コピーしました',
      install: 'パッケージをインストール', installing: (m) => `${m} install を実行中…`, installFailed: 'インストールが完了しませんでした',
      manage: {rename: "名前を変更…", renameTitle: "ワークスペースの名前を変更", renameLabel: "新しいフォルダー名", trash: "ゴミ箱に入れる…", trashTitle: "「{name}」をゴミ箱に入れますか？", trashBody: "フォルダー全体がゴミ箱に移動します。あとでゴミ箱から戻せます。", ok: "OK", cancel: "キャンセル", renamed: "名前を変更しました", trashed: "ゴミ箱に入れました"},
      more: 'その他の操作', open: '開く', openFolder: 'VS Code でフォルダーを開く', copyPath: 'フォルダーのパスをコピー', pathCopied: 'パスをコピーしました', reveal: { mac: 'Finder で表示', win: 'エクスプローラーで表示', linux: 'ファイルマネージャーで開く' }[os], stopServer: 'サーバーを停止', showLog: 'ログを表示', removeFromList: '一覧から削除', close: '閉じる', noLog: 'まだ出力はありません',
      newVersion: (v) => `新しいバージョン ${v}`, updateTo: (name, from, to) => `${name} を ${from} から ${to} に更新`, updating: (name, to) => `${name} を ${to} に更新中…`, updateFailed: '更新が完了しませんでした',
      back: '戻る', zoomIn: '拡大', zoomOut: '縮小', zoomReset: '100% に戻す', reload: '再読み込み', external: 'ブラウザーで開く', remove: '削除', starting: '起動中…', retry: '再試行',
      errors: {
        no_trash: "このコンピュータではゴミ箱に入れられません。ファイルマネージャーで削除してください",
        bad_path: 'フルパスを入力してください', missing: 'このフォルダーが見つかりません', not_workspace: 'open-x のワークスペースではありません',
        not_installed: 'このワークスペースのパッケージはまだインストールされていません', failed: 'サーバーが起動しませんでした', not_listed: 'このワークスペースが見つかりません',
        no_package_manager: 'pnpm も npm も見つかりません。先に Node.js をインストールしてください',
        no_node: 'Node.js が見つかりません。先にインストールしてください', exists: 'この名前はすでに使われています。別の名前にしてください', bad_name: '使えるのは英字、数字、- と _ だけです',
      },
      setup: {
        welcome: 'CoStaff Workspace へようこそ', lede: 'ドキュメントもスライドもシートも AI の同僚が作り、あなたはすぐ横で見て、いつでも直せます。',
        promise: '約 3 分・無料・アカウント不要・ファイルはあなたのコンピューターだけに',
        begin: '設定を始める', skip: 'ワークスペースはもうあります', step: (n) => `ステップ ${n} / 3`, next: '次へ', back: '前へ',
        checkTitle: 'コンピューターを確認', checkLede: 'ワークスペースを動かすには Node.js という無料のツールが必要です。', checking: '確認中…',
        nodeOk: (v) => `Node.js ${v} がインストールされています`, nodeMissing: 'Node.js はまだインストールされていません', nodeHow: 'ダウンロードしてインストーラーを開き、「続ける」を押していくだけです。終わったら戻って「もう一度確認」を押してください。',
        download: 'Node.js をダウンロード', recheck: 'もう一度確認',
        kindTitle: '最初に何を作りますか？', kindLede: 'まずひとつ選んでください。あとからいつでも追加できます。',
        about: { 'open-doc': '報告書や企画書を A4 で。PDF にもできます', 'open-dashboard': 'データをグラフと数字のボードに', 'open-slide': 'そのまま発表できるスライド', 'open-spreadsheet': 'Excel のような表、数式も使えます', 'open-design-frame': 'Web サイトやアプリの画面デザイン' },
        placeTitle: 'どこに置きますか？', placeLede: 'ここに新しいフォルダーを作ります。それがあなたのワークスペースです。',
        name: '名前', where: '場所', change: '変更', willCreate: '作成先', create: '作成',
        inProject: 'いま開いているプロジェクトの中なので、隣の AI エージェントからも見えます。',
        making: 'ワークスペースを作成中', makingLede: '初回は 1〜3 分ほどかかります。このウィンドウは閉じないでください。',
        steps: { init: 'テンプレートをダウンロード', install: '必要なパッケージをインストール', done: '完了' }, details: '詳細を表示', failed: '作成できませんでした', tryAgain: '再試行',
        readyTitle: '準備ができました！', readyLede: (kind) => `最初の${kind}ワークスペースができました。`,
        tryPrompt: '次に、この一文を隣の AI エージェントに貼り付けてみてください：',
        prompts: { 'open-doc': (n) => `${n} に 2 ページの会社紹介を書いて`, 'open-dashboard': (n) => `${n} にサンプルデータで売上ダッシュボードを作って`, 'open-slide': (n) => `${n} に 5 枚の製品紹介スライドを作って`, 'open-spreadsheet': (n) => `${n} に今月の家計簿を作って`, 'open-design-frame': (n) => `${n} にカフェのトップページをデザインして` },
        openFolderLede: 'このフォルダーはまだエディターで開かれていないため、AI エージェントからは見えません。', openFolder: 'フォルダーを開いて始める', start: '始める', later: 'あとで。このまま始める',
      },
  },
  ko: {
      add: '추가', search: '검색하거나 폴더 경로 붙여넣기', searchShort: '검색', menu: '더 많은 옵션', none: '아직 워크스페이스가 없습니다', noMatch: '일치하는 워크스페이스가 없습니다',
      all: '전체', running: '실행 중', inProject: '현재 프로젝트', kinds: { 'open-doc': '문서', 'open-dashboard': '대시보드', 'open-slide': '슬라이드', 'open-spreadsheet': '시트', 'open-design-frame': '디자인' },
      importing: { menu: 'Word 파일 가져오기…', busy: '{name} 가져오는 중…', done: '가져왔습니다', doneWarn: '가져왔습니다. Word 항목 {n}개는 유지되지 않습니다', failed: '가져오지 못했습니다. 로그를 확인하세요', drop: '놓으면 문서로 가져옵니다' },
      items: { show: '내용 보기', hide: '내용 접기', none: '아직 내용이 없습니다', all: '모두 보기 ({n}개)', updated: '방금 업데이트', updates: '업데이트 {n}개' },
      newWorkspace: '새 워크스페이스', collapseAll: '모두 접기',
      views: { time: '시간순', folders: '폴더별' },
      groups: { running: '실행 중', today: '오늘', week: '이번 주', month: '이번 달', older: '이전' },
      start: '첫 워크스페이스 만들기', askAgent: '또는 에이전트에게 부탁하기', agentPrompt: 'open-spreadsheet로 이번 달 예산표 워크스페이스를 만들어 줘', addFolder: '기존 폴더 추가', byHand: '명령어로 만들기', copy: '복사', copied: '복사됨',
      install: '패키지 설치', installing: (m) => `${m} install 실행 중…`, installFailed: '설치가 완료되지 않았습니다',
      manage: {rename: "이름 변경…", renameTitle: "워크스페이스 이름 변경", renameLabel: "새 폴더 이름", trash: "휴지통으로 이동…", trashTitle: "\"{name}\"을(를) 휴지통으로 옮길까요?", trashBody: "폴더 전체가 휴지통으로 이동합니다. 나중에 휴지통에서 되돌릴 수 있습니다.", ok: "확인", cancel: "취소", renamed: "이름을 변경했습니다", trashed: "휴지통으로 옮겼습니다"},
      more: '더 보기', open: '열기', openFolder: 'VS Code에서 폴더 열기', copyPath: '폴더 경로 복사', pathCopied: '경로를 복사했습니다', reveal: { mac: 'Finder에서 보기', win: '파일 탐색기에서 보기', linux: '파일 관리자에서 열기' }[os], stopServer: '서버 중지', showLog: '로그 보기', removeFromList: '목록에서 제거', close: '닫기', noLog: '아직 출력이 없습니다',
      newVersion: (v) => `새 버전 ${v}`, updateTo: (name, from, to) => `${name}을(를) ${from}에서 ${to}(으)로 업데이트`, updating: (name, to) => `${name}을(를) ${to}(으)로 업데이트 중…`, updateFailed: '업데이트가 완료되지 않았습니다',
      back: '뒤로', zoomIn: '확대', zoomOut: '축소', zoomReset: '100%로 되돌리기', reload: '새로고침', external: '브라우저에서 열기', remove: '제거', starting: '시작 중…', retry: '다시 시도',
      errors: {
        no_trash: "이 컴퓨터에서는 휴지통으로 옮길 수 없습니다. 파일 관리자에서 삭제하세요",
        bad_path: '전체 경로를 입력하세요', missing: '이 폴더를 찾을 수 없습니다', not_workspace: 'open-x 워크스페이스가 아닙니다',
        not_installed: '이 워크스페이스는 아직 패키지가 설치되지 않았습니다', failed: '서버가 시작되지 않았습니다', not_listed: '이 워크스페이스를 찾을 수 없습니다',
        no_package_manager: 'pnpm이나 npm을 찾을 수 없습니다. 먼저 Node.js를 설치하세요',
        no_node: 'Node.js를 찾을 수 없습니다. 먼저 설치하세요', exists: '이미 사용 중인 이름입니다. 다른 이름을 고르세요', bad_name: '영문자, 숫자, -, _만 쓸 수 있습니다',
      },
      setup: {
        welcome: 'CoStaff Workspace에 오신 것을 환영합니다', lede: '문서, 슬라이드, 시트는 AI 동료가 만들고, 당신은 바로 옆에서 보면서 언제든 고칠 수 있습니다.',
        promise: '약 3분・무료・계정 불필요・파일은 내 컴퓨터에만',
        begin: '설정 시작', skip: '이미 워크스페이스가 있어요', step: (n) => `3단계 중 ${n}단계`, next: '다음', back: '이전',
        checkTitle: '컴퓨터 확인', checkLede: '워크스페이스를 실행하려면 Node.js라는 무료 도구가 필요합니다.', checking: '확인 중…',
        nodeOk: (v) => `Node.js ${v}가 설치되어 있습니다`, nodeMissing: '아직 Node.js가 설치되지 않았습니다', nodeHow: '내려받은 설치 파일을 열고 "계속"만 누르면 됩니다. 설치가 끝나면 돌아와서 "다시 확인"을 누르세요.',
        download: 'Node.js 내려받기', recheck: '다시 확인',
        kindTitle: '무엇부터 만들까요?', kindLede: '하나를 고르세요. 나중에 언제든 더 추가할 수 있습니다.',
        about: { 'open-doc': 'A4로 정리되는 보고서와 기획서, PDF로 저장 가능', 'open-dashboard': '데이터를 차트와 숫자 보드로', 'open-slide': '바로 발표할 수 있는 슬라이드', 'open-spreadsheet': 'Excel 같은 표, 수식 사용 가능', 'open-design-frame': '웹사이트와 앱 화면 디자인' },
        placeTitle: '어디에 둘까요?', placeLede: '여기에 새 폴더를 만듭니다. 그 폴더가 당신의 워크스페이스입니다.',
        name: '이름', where: '위치', change: '변경', willCreate: '생성 위치', create: '만들기',
        inProject: '지금 열린 프로젝트 안이라 옆의 AI 에이전트도 볼 수 있습니다.',
        making: '워크스페이스를 만드는 중', makingLede: '처음에는 1~3분 정도 걸립니다. 이 창을 닫지 마세요.',
        steps: { init: '템플릿 내려받기', install: '필요한 패키지 설치', done: '완료' }, details: '과정 보기', failed: '만들지 못했습니다', tryAgain: '다시 시도',
        readyTitle: '준비됐습니다!', readyLede: (kind) => `첫 ${kind} 워크스페이스가 만들어졌습니다.`,
        tryPrompt: '이제 이 문장을 옆의 AI 에이전트에게 붙여넣어 보세요:',
        prompts: { 'open-doc': (n) => `${n}에 두 페이지짜리 회사 소개서를 써 줘`, 'open-dashboard': (n) => `${n}에 예제 데이터로 매출 대시보드를 만들어 줘`, 'open-slide': (n) => `${n}에 5장짜리 제품 소개 슬라이드를 만들어 줘`, 'open-spreadsheet': (n) => `${n}에 이번 달 가계부를 만들어 줘`, 'open-design-frame': (n) => `${n}에 카페 홈페이지를 디자인해 줘` },
        openFolderLede: '이 폴더는 아직 편집기에서 열려 있지 않아 AI 에이전트가 볼 수 없습니다.', openFolder: '폴더 열고 시작하기', start: '시작하기', later: '나중에, 바로 시작',
      },
  },
  en: {
      add: 'Add', search: 'Search, or paste a folder path', searchShort: 'Search', menu: 'More options', none: 'No workspaces yet', noMatch: 'No matching workspaces',
      all: 'All', running: 'Running', inProject: 'This project', kinds: { 'open-doc': 'Docs', 'open-dashboard': 'Dashboards', 'open-slide': 'Slides', 'open-spreadsheet': 'Sheets', 'open-design-frame': 'Designs' },
      importing: { menu: 'Import a Word file…', busy: 'Importing {name}…', done: 'Imported', doneWarn: 'Imported; {n} Word item(s) could not be kept', failed: 'Import failed; see the log for why', drop: 'Drop to import as a document' },
      items: { show: 'Show contents', hide: 'Hide contents', none: 'Nothing here yet', all: 'Show all {n}', updated: 'Updated just now', updates: '{n} updated' },
      newWorkspace: 'New workspace', collapseAll: 'Collapse all',
      views: { time: 'By time', folders: 'By folder' },
      groups: { running: 'Running', today: 'Today', week: 'This week', month: 'This month', older: 'Earlier' },
      start: 'Start your first workspace', askAgent: 'Or ask your agent', agentPrompt: 'Create an open-spreadsheet workspace with a budget for this month', addFolder: 'Add an existing folder', byHand: 'Create with a command', copy: 'Copy', copied: 'Copied',
      install: 'Install packages', installing: (m) => `Running ${m} install…`, installFailed: 'The install did not finish',
      manage: {rename: "Rename…", renameTitle: "Rename workspace", renameLabel: "New folder name", trash: "Move to Trash…", trashTitle: "Move \"{name}\" to the Trash?", trashBody: "The whole folder goes to the Trash, and can be put back from there.", ok: "OK", cancel: "Cancel", renamed: "Renamed", trashed: "Moved to the Trash"},
      more: 'More actions', open: 'Open', openFolder: 'Open folder in VS Code', copyPath: 'Copy folder path', pathCopied: 'Path copied', reveal: { mac: 'Reveal in Finder', win: 'Reveal in File Explorer', linux: 'Open in file manager' }[os], stopServer: 'Stop server', showLog: 'Show log', removeFromList: 'Remove from list', close: 'Close', noLog: 'No output yet',
      newVersion: (v) => `New ${v}`, updateTo: (name, from, to) => `Update ${name} from ${from} to ${to}`, updating: (name, to) => `Updating ${name} to ${to}…`, updateFailed: 'The update did not finish',
      back: 'Back', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomReset: 'Reset to 100%', reload: 'Reload', external: 'Open in browser', remove: 'Remove', starting: 'Starting…', retry: 'Try again',
      errors: {
        no_trash: "This computer cannot move it to the Trash; delete it in your file manager",
        bad_path: 'Enter a full path', missing: 'No such folder', not_workspace: 'Not an open-x workspace',
        not_installed: 'This workspace\'s packages are not installed yet', failed: 'The server did not start', not_listed: 'Unknown workspace',
        no_package_manager: 'No pnpm or npm found: install Node.js first',
        no_node: 'Node.js was not found: install it first', exists: 'That name is taken: pick another', bad_name: 'Use only letters, digits, - and _',
      },
      setup: {
        welcome: 'Welcome to CoStaff Workspace', lede: 'Your AI colleague makes the documents, slides and sheets; you watch and edit them right beside it.',
        promise: 'About 3 minutes · free · no account · files stay on your computer',
        begin: 'Get started', skip: 'I already have workspaces', step: (n) => `Step ${n} of 3`, next: 'Next', back: 'Back',
        checkTitle: 'Check your computer', checkLede: 'Workspaces need a free tool called Node.js to run.', checking: 'Checking…',
        nodeOk: (v) => `Node.js ${v} is installed`, nodeMissing: 'Node.js is not installed yet', nodeHow: 'Download it, open the installer and keep pressing Continue. Then come back and press Check again.',
        download: 'Download Node.js', recheck: 'Check again',
        kindTitle: 'What do you want to make first?', kindLede: 'Pick one; you can add more any time.',
        about: { 'open-doc': 'Reports and proposals on A4 pages, saved as PDF', 'open-dashboard': 'Charts and numbers from your data', 'open-slide': 'Slides you can present right away', 'open-spreadsheet': 'Excel-like sheets with formulas', 'open-design-frame': 'Screens for websites and apps' },
        placeTitle: 'Where should it go?', placeLede: 'A new folder is made here; it is your workspace.',
        name: 'Name', where: 'Location', change: 'Change', willCreate: 'Creates', create: 'Create',
        inProject: 'In the project open now, so the AI agent beside it sees it too.',
        making: 'Making your workspace', makingLede: 'The first time takes 1 to 3 minutes. Keep this window open.',
        steps: { init: 'Download the template', install: 'Install what it needs', done: 'Done' }, details: 'Show details', failed: 'It was not created', tryAgain: 'Try again',
        readyTitle: 'All set!', readyLede: (kind) => `Your first ${kind.toLowerCase()} workspace is ready.`,
        tryPrompt: 'Next, paste this to the AI agent beside you:',
        prompts: { 'open-doc': (n) => `In ${n}, write a two-page company profile`, 'open-dashboard': (n) => `In ${n}, build a sales dashboard from the sample data`, 'open-slide': (n) => `In ${n}, make a 5-slide product introduction`, 'open-spreadsheet': (n) => `In ${n}, make a household budget for this month`, 'open-design-frame': (n) => `In ${n}, design a home page for a coffee shop` },
        openFolderLede: 'This folder is not open in the editor yet, so the AI agent cannot see it.', openFolder: 'Open the folder and start', start: 'Start', later: 'Not now, just start',
      },
  },
};
const T = I18N[LOCALE];
document.documentElement.lang = LOCALE;

const app = document.getElementById('app');

/** A name that may wrap after -, _ and ., so a narrow list breaks `open-doc-google-adk` between words. */
function breakable(name) {
  return String(name).split(/(?<=[-_.])/).flatMap((part, i) => (i ? [h('wbr'), part] : [part]));
}

/** The short placeholder while the list is narrow; the full one says paths may be pasted too. */
const NARROW = 220;
function fitPlaceholder(home, input) {
  const fit = () => {
    const text = home.clientWidth < NARROW + 28 ? T.searchShort : T.search;
    if (input.placeholder !== text) input.placeholder = text;
  };
  new ResizeObserver(fit).observe(home);
  fit();
}

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

const PATHS = {
  back: ['M15 18l-6-6 6-6'],
  reload: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  list: ['M8 6h12', 'M8 12h12', 'M8 18h12', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  upgrade: ['M12 19V5', 'M5 12l7-7 7 7'],
  copy: ['M9 9h10v10H9z', 'M5 15V5h10'],
  folder: ['M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2.2h8.6A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  chevron: ['M9 6l6 6-6 6'],
  folderPlus: ['M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2.2h8.6A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z', 'M12 11v6', 'M9 14h6'],
  collapse: ['M4 5h16v14H4z', 'M8 12h8'],
  pencil: ['M4 20h4L19 9l-4-4L4 16z', 'M13.5 6.5l4 4'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
  import: ['M12 4v11', 'M7.5 10.5L12 15l4.5-4.5', 'M5 19h14'],
  eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
  tree: ['M5 4v13a2 2 0 0 0 2 2h3', 'M5 9h5', 'M13 7h7', 'M13 12h7', 'M13 17h7'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  alert: ['M12 8v5', 'M12 16.5h.01', 'M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'],
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'i');
  for (const d of PATHS[name]) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
const iconButton = (name, label, onclick) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick }, icon(name));

// Antigravity opens the panel with ?token=; every API call carries it back.
const TOKEN = new URLSearchParams(location.search).get('token') ?? '';
// Set by a host whose webview blocks window.open (VS Code): it opens links for the page.
const HOST = new URLSearchParams(location.search).get('host') ?? '';
// VS Code gives each workspace its own editor tab: that tab's page shows just this one.
const SINGLE = new URLSearchParams(location.search).get('workspace');
/** A page of the workspace to show first (`/d/q1`), from a link that named a document. */
let pendingRoute = new URLSearchParams(location.search).get('at');
/** Shows a page of the open workspace; set while one is open. */
let goToRoute = null;

/** `route` resolved against the workspace's address; the address itself for anything off its origin. */
function pageAt(url, route) {
  if (!route) return url;
  try {
    const target = new URL(route, url);
    return target.origin === new URL(url).origin ? target.href : url;
  } catch {
    return url;
  }
}
/** In VS Code the list's page opens workspaces in tabs of their own rather than in place. */
const TABS = HOST === 'vscode' && !SINGLE;

async function api(path, body) {
  const auth = TOKEN ? { 'X-Sidecar-Token': TOKEN } : {};
  const res = await fetch(path, body === undefined ? { headers: auth } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CoStaff': '1', ...auth },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'internal'), { code: data.error, log: data.log });
  return data;
}
const message = (e) => T.errors[e.code] ?? e.message;

const LAST = 'costaff-workspace:last';
const remember = (dir) => {
  try {
    if (dir) localStorage.setItem(LAST, dir);
    else localStorage.removeItem(LAST);
  } catch {
    // Storage may be blocked in the webview; the panel then starts on the list.
  }
};

// ---------- the list ----------

/** open-x workspaces in the project Antigravity has selected, from its workspace-change message. */
let inProject = [];
/** The workspace shown, or null on the list. */
let current = null;

const take = (w, error, route) => async () => {
  try {
    openWorkspace(await api('/api/workspaces/add', { path: w.path }), route);
  } catch (e) {
    if (error) error.textContent = message(e);
  }
};

/** The list's search, filter and folded groups; kept across re-renders. */
let query = '';
let filter = 'all';
const folded = new Set(['older']);
/** The list as a folder tree (the default) or as time groups; remembered. Folded folders, by path, for this panel. */
const VIEW_KEY = 'costaff-workspace:view';
let view = (() => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'time' ? 'time' : 'folders';
  } catch {
    return 'folders';
  }
})();
const foldedDirs = new Set();
/** Workspaces whose items (documents, decks, …) are shown under them, and those items once read. */
const openRows = new Set();
const itemsOf = new Map();
/** Items changed on disk while the list was open (by an agent, or anyone): "path\nid" → when. */
const fresh = new Map();
const FRESH_MS = 30 * 60 * 1000;
const isFresh = (dir, id) => Date.now() - (fresh.get(`${dir}\n${id}`) ?? 0) < FRESH_MS;
const freshIn = (dir) => [...fresh.entries()].filter(([k, t]) => k.startsWith(`${dir}\n`) && Date.now() - t < FRESH_MS).length;
// The server watches each workspace whose items were listed and says what changed.
if (typeof EventSource === 'function' && !SINGLE) {
  const events = new EventSource(`/api/events?token=${encodeURIComponent(TOKEN)}`);
  events.onmessage = (e) => {
    let d;
    try {
      d = JSON.parse(e.data);
    } catch {
      return;
    }
    if (typeof d?.path !== 'string' || typeof d?.id !== 'string') return;
    fresh.set(`${d.path}\n${d.id}`, Date.now());
    itemsOf.delete(d.path);
    refreshRow(d.path);
  };
}
// /…, ~/…, and on Windows C:\…, \\server\… and ~\….
const looksLikePath = (q) => /^([\\/]|~[\\/]|[A-Za-z]:[\\/])/.test(q);

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto', style: 'short' });
function ago(iso) {
  if (!iso) return '';
  const s = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(s) >= size) return rtf.format(Math.round(s / size), unit);
  }
  return rtf.format(0, 'minute');
}

const rtfShort = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto', style: 'narrow' });
/** ago(), as short as the language allows ("4d ago", "4天前"), for item rows. */
function agoShort(iso) {
  if (!iso) return '';
  const s = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(s) >= size) return rtfShort.format(Math.round(s / size), unit);
  }
  return rtfShort.format(0, 'minute');
}

/** Which time group a workspace falls in. */
function groupOf(w) {
  if (w.server?.state === 'ready') return 'running';
  const t = Date.parse(w.modifiedAt ?? '');
  if (!t) return 'older';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (t >= start.getTime()) return 'today';
  const days = (Date.now() - t) / 86400000;
  return days < 7 ? 'week' : days < 31 ? 'month' : 'older';
}
const GROUPS = ['running', 'today', 'week', 'month', 'older'];

/**
 * The folders the workspaces are in, as a tree: one node per folder, its workspaces and its
 * subfolders. A folder holding only one subfolder and no workspace merges into it
 * (~/workspace/open-x/0.playground), so the tree has no empty steps.
 */
function folderTree(rows, home) {
  const root = { key: '', label: '', dirs: new Map(), items: [] };
  for (const w of rows) {
    const dir = tidy(parentOf(w.path), home);
    const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
    // The first part keeps its root: ~, / or C:\.
    const m = dir.match(/^(~|[A-Za-z]:[\\/]?|[\\/])(.*)$/);
    const parts = m ? [m[1], ...m[2].split(/[\\/]/)] : dir.split(/[\\/]/);
    let node = root;
    for (const part of parts.filter(Boolean)) {
      if (!node.dirs.has(part)) {
        const key = node.key ? (node.key.endsWith(sep) ? node.key + part : node.key + sep + part) : part;
        node.dirs.set(part, { key, label: part, sep, dirs: new Map(), items: [] });
      }
      node = node.dirs.get(part);
    }
    node.items.push(w);
  }
  const merge = (node) => {
    while (!node.items.length && node.dirs.size === 1) {
      const [child] = node.dirs.values();
      const joined = node.label.endsWith(child.sep) ? node.label + child.label : node.label + child.sep + child.label;
      node = { ...child, label: node.label ? joined : child.label };
    }
    node.dirs = new Map([...node.dirs.values()].map(merge).map((d) => [d.key, d]));
    return node;
  };
  const top = merge(root);
  return top.label ? [top] : [...top.dirs.values()];
}
const countIn = (node) => node.items.length + [...node.dirs.values()].reduce((n, d) => n + countIn(d), 0);
const byName = (a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' });

async function showHome() {
  remember(null);
  current = null;
  const error = h('div', { class: 'error', role: 'alert' });
  const input = h('input', { type: 'search', placeholder: T.search, 'aria-label': T.search, spellcheck: 'false', value: query });
  const addButton = h('button', { class: 'btn primary', hidden: !looksLikePath(query.trim()) }, T.add);
  const add = async () => {
    error.textContent = '';
    try {
      const row = await api('/api/workspaces/add', { path: input.value.trim() });
      query = '';
      openWorkspace(row);
    } catch (e) {
      error.textContent = message(e);
    }
  };
  addButton.addEventListener('click', add);
  input.addEventListener('keydown', (e) => e.key === 'Enter' && looksLikePath(input.value.trim()) && add());

  const count = h('span', { class: 'count' });
  // The list's own zoom and a reload, as a workspace's bar has: the list no longer reloads by itself.
  const listLevel = h('button', { class: 'zoom-level', title: T.zoomReset, 'aria-label': T.zoomReset });
  const listOut = iconButton('minus', T.zoomOut, () => setListZoom(stepZoom(listZoom, -1)));
  const listIn = iconButton('plus', T.zoomIn, () => setListZoom(stepZoom(listZoom, 1)));
  listLevel.addEventListener('click', () => setListZoom(1));
  const reloadList = iconButton('reload', T.reload, async () => {
    reloadList.classList.add('spinning');
    await Promise.all([load(true), new Promise((r) => setTimeout(r, 400))]);
    reloadList.classList.remove('spinning');
  });
  reloadList.classList.add('reload-list');
  const chips = h('div', { class: 'chips', role: 'tablist' });
  // A narrow list has no room for the chips and the reload: one ☰ button holds them.
  let chipChoices = [];
  const menuButton = iconButton('menu', T.menu, (e) => {
    e.stopPropagation();
    popMenu(e.currentTarget, [
      ...chipChoices.map(({ id, label, color, n }) =>
        menuItem(id === filter ? 'check' : null, [color ? swatch(color) : null, h('span', { class: 'grow' }, label), h('span', { class: 'n' }, String(n))], () => { filter = id; paint(); }, id === filter)),
      chipChoices.length ? h('div', { class: 'menu-sep', role: 'separator' }) : null,
      menuItem('folderPlus', T.newWorkspace, () => { guideFromList = true; setupCheck(); }),
      view === 'folders' ? menuItem('collapse', T.collapseAll, collapseAll) : null,
      menuItem(view === 'folders' ? 'clock' : 'tree', T.views[view === 'folders' ? 'time' : 'folders'], () => setView(view === 'folders' ? 'time' : 'folders')),
      menuItem('reload', T.reload, () => reloadList.click()),
    ]);
  });
  menuButton.classList.add('list-menu');
  const viewButton = iconButton(view === 'folders' ? 'clock' : 'tree', view === 'folders' ? T.views.time : T.views.folders, () => setView(view === 'folders' ? 'time' : 'folders'));
  viewButton.classList.add('view-toggle');
  // A new workspace; and Collapse all, which folds every folder that holds workspaces but leaves
  // open the ones that only hold folders, so the folder structure stays in sight.
  const newButton = iconButton('folderPlus', T.newWorkspace, () => { guideFromList = true; setupCheck(); });
  newButton.classList.add('new-workspace');
  const collapseAll = () => {
    foldedDirs.clear();
    const fold = (node) => {
      if (node.items.length) foldedDirs.add(node.key);
      for (const d of node.dirs.values()) fold(d);
    };
    for (const node of folderTree(sorted, home)) fold(node);
    openRows.clear();
    paint();
  };
  const collapseButton = iconButton('collapse', T.collapseAll, collapseAll);
  collapseButton.classList.add('collapse-all');
  const setView = (v) => {
    view = v;
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // No storage: the choice lasts until the panel reloads.
    }
    const next = v === 'folders' ? 'time' : 'folders';
    viewButton.replaceChildren(icon(next === 'folders' ? 'tree' : 'clock'));
    viewButton.dataset.tip = T.views[next];
    viewButton.setAttribute('aria-label', T.views[next]);
    paint();
  };
  const list = h('div', { class: 'groups' });
  app.replaceChildren(
    h('div', { class: 'home' },
      h('header', { class: 'head' },
        h('img', { src: 'icons/logo.svg', alt: '' }),
        h('span', { class: 'title' }, 'CoStaff Workspace'),
        count,
        h('span', { class: 'grow' }),
        h('div', { class: 'zoom' }, listOut, listLevel, listIn),
        newButton,
        collapseButton,
        viewButton,
        reloadList,
        menuButton,
      ),
      h('div', { class: 'search' }, icon('search'), input, addButton),
      error,
      chips,
      list,
    ),
  );
  fitPlaceholder(app.querySelector('.home'), input);
  for (const b of app.querySelectorAll('.head .icon-btn')) {
    b.dataset.tip = b.getAttribute('aria-label') ?? '';
    b.removeAttribute('title');
  }

  // The list, (re)loaded by load(): at first, and when the host says something changed (a
  // workspace tab opened or closed). Repainted only when what it shows changed, and never
  // touching the search box, so typing is not interrupted. No polling.
  let data = null;
  let home = '';
  let sorted = [];
  let options = [];
  let projectPaths = new Set();
  const tests = {
    all: () => true,
    running: (w) => w.server?.state === 'ready',
    project: (w) => projectPaths.has(w.path),
  };
  const passes = (w) => (tests[filter] ?? ((x) => x.framework?.id === filter))(w);
  let shownAs = '';
  let loadingItems = false;
  /** `force`: the reload button; ask the server to look at the folders again. */
  const load = async (force = false) => {
    let fresh;
    try {
      fresh = await api(force ? '/api/workspaces?fresh=1' : '/api/workspaces');
    } catch (e) {
      if (!data) error.textContent = message(e);
      return;
    }
    if (myHome !== homeShown) return;
    data = fresh;
    home = data.home ?? '';
    // One list from three sources: added here, in the selected project, recent in CoStaff.
    const all = new Map();
    for (const w of data.workspaces) all.set(w.path, { ...w, added: true });
    for (const w of [...inProject, ...data.suggestions]) if (!all.has(w.path)) all.set(w.path, w);
    projectPaths = new Set(inProject.map((w) => w.path));
    sorted = [...all.values()].sort((a, b) => (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? ''));
    count.textContent = sorted.length ? String(sorted.length) : '';
    options = [
      ['all', T.all, null],
      ...(sorted.some(tests.running) ? [['running', T.running, '#34a853']] : []),
      ...(projectPaths.size ? [['project', T.inProject, null]] : []),
      ...Object.entries(T.kinds)
        .filter(([id]) => sorted.some((w) => w.framework?.id === id))
        .map(([id, label]) => [id, label, sorted.find((w) => w.framework?.id === id).framework.color]),
    ];
    if (!options.some(([id]) => id === filter)) filter = 'all';
    // What the rows show: who, running or not, and "x minutes ago" (which moves each minute).
    const now = sorted.map((w) => `${w.path}|${w.server?.state}|${ago(w.modifiedAt)}`).join('\n') + `|${projectPaths.size}`;
    if (now === shownAs) return;
    shownAs = now;
    paint();
  };
  const myHome = ++homeShown;
  refreshHome = load;
  const homeEl = app.querySelector('.home');
  const setListZoom = (z) => {
    listZoom = z;
    // CSS zoom keeps the list's layout and scrolling right, unlike a scale transform.
    homeEl.style.zoom = String(z);
    listLevel.textContent = `${Math.round(z * 100)}%`;
    listOut.disabled = z === ZOOMS[0];
    listIn.disabled = z === ZOOMS[ZOOMS.length - 1];
    try {
      localStorage.setItem(LIST_ZOOM_KEY, String(z));
    } catch {
      // No storage: the level lasts until the panel reloads.
    }
  };
  setListZoom(listZoom);

  const paint = () => {
    const q = query.trim().toLowerCase();
    addButton.hidden = !looksLikePath(q);
    const searching = Boolean(q) && !looksLikePath(q);
    // A search finds documents too: each workspace's items (by title or folder name), read once.
    const hitsOf = (w) => {
      if (!searching) return null;
      const hits = (itemsOf.get(w.path) ?? []).filter((it) => `${it.title ?? ''} ${it.id}`.toLowerCase().includes(q));
      return hits.length ? hits : null;
    };
    const matches = (w) => !searching || `${w.name} ${w.path}`.toLowerCase().includes(q) || Boolean(hitsOf(w));
    if (searching && !loadingItems) {
      const missing = sorted.filter((w) => !itemsOf.has(w.path));
      if (missing.length) {
        loadingItems = true;
        (async () => {
          for (let i = 0; i < missing.length; i += 6) {
            await Promise.all(missing.slice(i, i + 6).map((w) => api(`/api/items?path=${encodeURIComponent(w.path)}`)
              .then((d) => itemsOf.set(w.path, d.items ?? []), () => itemsOf.set(w.path, []))));
          }
          loadingItems = false;
          if (myHome === homeShown && query.trim()) paint();
        })();
      }
    }

    chipChoices = [];
    menuButton.classList.toggle('filtered', filter !== 'all');
    chips.replaceChildren(
      ...options.map(([id, label, color]) => {
        const n = sorted.filter((w) => matches(w) && (tests[id] ?? ((x) => x.framework?.id === id))(w)).length;
        chipChoices.push({ id, label, color, n });
        const chip = h('button', { class: id === filter ? 'chip on' : 'chip', role: 'tab', 'aria-selected': String(id === filter),
          onclick: () => { filter = id; paint(); } },
          color ? swatch(color) : null,
          label,
          h('span', { class: 'n' }, String(n)),
        );
        return chip;
      }),
    );

    if (!sorted.length && !searching) {
      chips.replaceChildren();
      list.replaceChildren(welcome(data.frameworks ?? [], error));
      return;
    }
    const shown = sorted.filter((w) => passes(w) && matches(w));
    if (!shown.length) {
      list.replaceChildren(h('div', { class: 'empty' }, icon('search'), h('span', {}, searching ? T.noMatch : T.none)));
      return;
    }
    list.classList.toggle('tree', view === 'folders');
    collapseButton.hidden = view !== 'folders';
    if (view === 'folders') {
      const folder = (node, depth) => {
        // While searching every folder is open: a hit should never be hidden.
        const isFolded = foldedDirs.has(node.key) && !searching;
        return h('section', { class: 'folder' },
          h('button', { class: 'group-head folder-head', title: node.key, 'aria-expanded': String(!isFolded),
            onclick: () => { foldedDirs.has(node.key) ? foldedDirs.delete(node.key) : foldedDirs.add(node.key); paint(); } },
            h('span', { class: isFolded ? 'chev' : 'chev open' }, icon('chevron')),
            icon('folder'),
            h('bdi', { class: 'folder-name' }, node.label),
            h('span', { class: 'n' }, String(countIn(node))),
          ),
          isFolded ? null : h('div', { class: 'folder-body' },
            [...node.dirs.values()].sort(byName).map((d) => folder(d, depth + 1)),
            node.items.length ? h('div', { class: 'list' }, node.items.map((w) => row(w, home, error, hitsOf(w)))) : null,
          ),
        );
      };
      list.replaceChildren(...folderTree(shown, home).sort(byName).map((n) => folder(n, 0)));
      return;
    }
    list.replaceChildren(
      ...GROUPS.map((g) => {
        const rows = shown.filter((w) => groupOf(w) === g);
        if (!rows.length) return null;
        // While searching every group is open: a hit should never be hidden.
        const isFolded = folded.has(g) && !searching;
        return h('section', { class: 'group' },
          h('button', { class: 'group-head', 'aria-expanded': String(!isFolded),
            onclick: () => { folded.has(g) ? folded.delete(g) : folded.add(g); paint(); } },
            h('span', { class: isFolded ? 'chev' : 'chev open' }, icon('chevron')),
            T.groups[g],
            h('span', { class: 'n' }, String(rows.length)),
          ),
          isFolded ? null : h('div', { class: 'list' }, rows.map((w) => row(w, home, error, hitsOf(w)))),
        );
      }).filter(Boolean),
    );
  };
  input.addEventListener('input', () => {
    query = input.value;
    paint();
  });
  await load();
}

/** The list now showing (each showHome call is a new one), and how to reload it. */
let homeShown = 0;
let refreshHome = null;

/** Copies text, with the clipboard API where the frame may use it, else the old way. */
async function copyText(text) {
  if (HOST === 'vscode') {
    window.parent.postMessage({ type: 'write-clipboard', text }, '*');
    return true;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = h('textarea', { readonly: true, 'aria-hidden': 'true', class: 'offscreen' });
    area.value = text;
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** A line of text to copy: shown in full, with a button that says when it worked. */
function copyLine(text, cls = 'cmd') {
  const label = h('span', {}, T.copy);
  const button = h('button', { class: 'copy', 'aria-label': `${T.copy}: ${text}`, onclick: async () => {
    if (!(await copyText(text))) return;
    label.textContent = T.copied;
    setTimeout(() => (label.textContent = T.copy), 1500);
  } }, icon('copy'), label);
  return h('div', { class: `copy-line ${cls}` }, h('code', {}, text), button);
}

/** Set while VS Code's folder picker is open: a picked folder is taken only then. */
let pickPending = false;

/** Asks the host for a folder: VS Code has a picker; elsewhere the search box takes a path. */
function addFolder(error) {
  if (HOST === 'vscode') {
    pickPending = true;
    return window.parent.postMessage({ type: 'pick-folder' }, '*');
  }
  const input = document.querySelector('.search input');
  if (input) {
    input.value = '~/';
    input.dispatchEvent(new Event('input'));
    input.focus();
  }
  if (error) error.textContent = '';
}

/** No workspace anywhere yet: each kind's command, a line for the agent, and a folder to add. */
function welcome(frameworks, error) {
  return h('section', { class: 'welcome' },
    h('h2', {}, T.start),
    h('button', { class: 'btn primary big', onclick: setupCheck }, ST.begin),
    h('h3', {}, T.askAgent),
    copyLine(T.agentPrompt, 'prompt'),
    h('button', { class: 'btn ghost', onclick: () => addFolder(error) }, icon('folder'), T.addFolder),
    // For whoever would rather type the command: each kind's, folded away.
    h('details', { class: 'by-hand' }, h('summary', {}, T.byHand),
      h('div', { class: 'starters' }, frameworks.map((f) =>
        h('div', { class: 'starter' },
          h('img', { src: f.icon, alt: '' }),
          h('div', { class: 'starter-text' }, h('div', { class: 'starter-name' }, T.kinds[f.id] ?? f.name, h('span', {}, f.name)), copyLine(f.create)),
        ),
      )),
    ),
  );
}

/** A colour square; set through CSSOM, as the CSP allows no style attributes. */
/** A menu item: an icon (or room for one, so labels line up), a label, and what it does. */
function menuItem(iconName, label, fn, checked) {
  return h('button', { class: 'menu-item', role: checked === undefined ? 'menuitem' : 'menuitemradio', 'aria-checked': checked === undefined ? null : String(checked), onclick: fn },
    iconName ? icon(iconName) : h('span', { class: 'i-space' }), label);
}

/** A menu under `anchor`, kept inside the window; a click on an item, a click outside or Escape closes it. */
function popMenu(anchor, items) {
  document.querySelector('.menu')?.remove();
  const menu = h('div', { class: 'menu', role: 'menu' }, items);
  for (const item of menu.querySelectorAll('.menu-item')) item.addEventListener('click', () => menu.remove());
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  const z = Number(document.querySelector('.home')?.style.zoom || 1);
  const width = menu.offsetWidth;
  menu.style.top = `${Math.min(r.bottom * z + 4, window.innerHeight - menu.offsetHeight - 8)}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right * z - width, window.innerWidth - width - 8))}px`;
  menu.querySelector('button')?.focus();
  const close = (e) => {
    if (e.type === 'keydown' && e.key !== 'Escape') return;
    if (e.type === 'pointerdown' && menu.contains(e.target)) return;
    menu.remove();
    window.removeEventListener('pointerdown', close, true);
    window.removeEventListener('keydown', close, true);
  };
  window.addEventListener('pointerdown', close, true);
  window.addEventListener('keydown', close, true);
}

function swatch(color) {
  const el = h('span', { class: 'swatch' });
  el.style.background = color;
  return el;
}

/** The ⋯ menu of a row: open, the folder, the server, the list. */
function rowMenu(anchor, w, open, error) {
  document.querySelector('.menu')?.remove();
  const running = w.server?.state === 'ready' || w.server?.state === 'starting';
  const act = (fn) => async (e) => {
    e.stopPropagation();
    menu.remove();
    try {
      await fn();
    } catch (err) {
      if (error) error.textContent = message(err);
    }
  };
  const item = (iconName, label, fn, cls = '') => h('button', { class: `menu-item ${cls}`.trim(), role: 'menuitem', onclick: act(fn) }, icon(iconName), label);
  // Four groups, most used first: open or add to it; where it is; its server; out of the list.
  const groups = [
    [
      item('external', T.open, open),
      w.framework?.id === 'open-doc' ? item('import', T.importing.menu, () => pickAndImport(w, error)) : null,
    ],
    [
      HOST === 'vscode' ? item('folder', T.openFolder, () => window.parent.postMessage({ type: 'open-folder', path: w.path }, '*')) : null,
      item('eye', T.reveal, () => api('/api/reveal', { path: w.path })),
      item('copy', T.copyPath, async () => {
        if (await copyText(w.path)) toast(T.pathCopied);
      }),
      w.added ? item('pencil', T.manage.rename, async () => {
        const name = await ask({ title: T.manage.renameTitle, body: T.manage.renameLabel, value: w.name });
        if (!name || name === w.name) return;
        await api('/api/rename', { path: w.path, name });
        window.parent.postMessage({ type: 'stopped', path: w.path }, '*');
        openRows.delete(w.path);
        itemsOf.delete(w.path);
        toast(T.manage.renamed);
        refreshHome?.(true);
      }) : null,
    ],
    [
      w.added ? item('list', T.showLog, () => showLog(w)) : null,
      running ? item('minus', T.stopServer, async () => {
        await api('/api/stop', { path: w.path });
        window.parent.postMessage({ type: 'stopped', path: w.path }, '*');
        refreshHome?.();
      }) : null,
    ],
    [
      w.added ? item('close', T.removeFromList, async () => {
        await api('/api/workspaces/remove', { path: w.path });
        refreshHome?.(true);
      }) : null,
      w.added ? item('trash', T.manage.trash, async () => {
        const yes = await ask({ title: T.manage.trashTitle.replace('{name}', w.name), body: T.manage.trashBody, ok: T.manage.trash.replace('…', ''), danger: true });
        if (!yes) return;
        await api('/api/trash', { path: w.path });
        window.parent.postMessage({ type: 'stopped', path: w.path }, '*');
        toast(T.manage.trashed);
        refreshHome?.(true);
      }, 'danger') : null,
    ],
  ].map((g) => g.filter(Boolean)).filter((g) => g.length);
  const menu = h('div', { class: 'menu', role: 'menu' },
    groups.flatMap((g, i) => (i ? [h('div', { class: 'menu-sep', role: 'separator' }), ...g] : g)),
  );
  document.body.append(menu);
  // Under the button, kept inside the window.
  const r = anchor.getBoundingClientRect();
  const z = Number(document.querySelector('.home')?.style.zoom || 1);
  const width = menu.offsetWidth;
  menu.style.top = `${Math.min(r.bottom * z + 4, window.innerHeight - menu.offsetHeight - 8)}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right * z - width, window.innerWidth - width - 8))}px`;
  menu.querySelector('button')?.focus();
  const close = (e) => {
    if (e.type === 'keydown' && e.key !== 'Escape') return;
    if (e.type === 'pointerdown' && menu.contains(e.target)) return;
    menu.remove();
    window.removeEventListener('pointerdown', close, true);
    window.removeEventListener('keydown', close, true);
  };
  window.addEventListener('pointerdown', close, true);
  window.addEventListener('keydown', close, true);
}

/**
 * A question in the panel itself: VS Code's webview ignores window.confirm and window.prompt.
 * With `value`, asks for a line of text; resolves with it (or true), or null when cancelled.
 */
function ask({ title, body = '', value = null, ok = T.manage.ok, danger = false }) {
  return new Promise((resolve) => {
    const input = value === null ? null : h('input', { type: 'text', value, spellcheck: 'false', 'aria-label': title });
    const dialog = h('dialog', { class: 'ask', 'aria-label': title });
    const done = (answer) => {
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(answer);
    };
    const form = h('form', { method: 'dialog' },
      h('h2', {}, title),
      body ? h('p', {}, body) : null,
      input,
      h('div', { class: 'ask-buttons' },
        h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, T.manage.cancel),
        h('button', { type: 'submit', class: danger ? 'btn danger' : 'btn primary' }, ok),
      ),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      done(input ? input.value.trim() : true);
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      done(null);
    });
    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();
    if (input) input.select();
    else dialog.querySelector('button[type=submit]')?.focus();
  });
}

/** A short note at the foot of the window that goes away by itself, read out by screen readers. */
function toast(text, ms = 1600) {
  document.querySelector('.toast')?.remove();
  const note = h('div', { class: 'toast', role: 'status' }, icon('check'), text);
  document.body.append(note);
  setTimeout(() => note.remove(), ms);
  return note;
}

/**
 * A Word (or Markdown) file into an open-doc workspace: the server writes it in, runs the
 * workspace's own `open-doc import` and answers with the new document's page, which opens.
 */
async function importInto(w, file, error) {
  if (!file || !/\.(docx|docm|dotx|dotm|md|markdown)$/i.test(file.name)) return;
  toast(T.importing.busy.replace('{name}', file.name), 120000);
  try {
    const row = w.added ? w : await api('/api/workspaces/add', { path: w.path });
    const res = await fetch(`/api/import?path=${encodeURIComponent(row.path)}&name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-CoStaff': '1', ...(TOKEN ? { 'X-Sidecar-Token': TOKEN } : {}) },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'import_failed'), { code: data.error });
    const n = data.warnings?.length ?? 0;
    toast(n ? T.importing.doneWarn.replace('{n}', String(n)) : T.importing.done, 4000);
    itemsOf.delete(row.path);
    openRows.add(row.path);
    openWorkspace(row, data.route);
    refreshHome?.();
  } catch (e) {
    document.querySelector('.toast')?.remove();
    if (error) error.textContent = T.errors[e.code] ?? T.importing.failed;
  }
}

/** Asks for a Word file with the browser's own picker, then imports it. */
function pickAndImport(w, error) {
  const input = h('input', { type: 'file', accept: '.docx,.docm,.dotx,.dotm,.md', hidden: true });
  input.addEventListener('change', () => { importInto(w, input.files?.[0], error); input.remove(); });
  document.body.append(input);
  input.click();
}

/** A workspace's dev server output, over the list. */
async function showLog(w) {
  const { log } = await api('/api/log', { path: w.path });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-label': `${T.showLog}: ${w.name}` },
    h('div', { class: 'sheet-head' }, h('span', {}, `${w.name}`), iconButton('close', T.close, () => sheet.remove())),
    h('pre', {}, log || T.noLog),
  );
  sheet.addEventListener('keydown', (e) => e.key === 'Escape' && sheet.remove());
  document.body.append(sheet);
  const pre = sheet.querySelector('pre');
  pre.scrollTop = pre.scrollHeight;
  sheet.querySelector('button')?.focus();
}

/** ~/… for a path under the home folder (\ on Windows, / elsewhere). */
const tidy = (p, home) => (home && (p === home || p.startsWith(`${home}/`) || p.startsWith(`${home}\\`)) ? `~${p.slice(home.length)}` : p);
/** The folder a path is in: /a for /a/b, C:\a for C:\a\b, the root for itself. */
const parentOf = (p) => {
  const cut = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  const parent = p.slice(0, cut);
  return parent === '' || /^[A-Za-z]:$/.test(parent) ? p.slice(0, cut + 1) : parent;
};

/**
 * A workspace's row, with a caret that shows its items under it: click one to open that page.
 * `hits`: while searching, the items that match, shown open. An open-doc row takes a dropped Word file.
 */
function row(w, home, error, hits = null) {
  const isOpen = openRows.has(w.path) || Boolean(hits?.length);
  const caret = h('button', { class: isOpen ? 'caret open' : 'caret', title: isOpen ? T.items.hide : T.items.show, 'aria-label': isOpen ? T.items.hide : T.items.show, 'aria-expanded': String(isOpen),
    onclick: (e) => {
      e.stopPropagation();
      openRows.has(w.path) ? openRows.delete(w.path) : openRows.add(w.path);
      refreshRow(w.path);
    } }, icon('chevron'));
  const n = freshIn(w.path);
  const entry = h('div', { class: 'entry', 'data-path': w.path }, workspaceRow(w, home, error, caret, n ? T.items.updates.replace('{n}', String(n)) : ''));
  if (isOpen) entry.append(itemList(w, error, hits));
  entry.redraw = () => row(w, home, error, hits);
  if (w.framework?.id === 'open-doc') {
    entry.addEventListener('dragover', (e) => {
      if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
      e.preventDefault();
      entry.classList.add('drop');
      entry.title = T.importing.drop;
    });
    entry.addEventListener('dragleave', () => entry.classList.remove('drop'));
    entry.addEventListener('drop', (e) => {
      e.preventDefault();
      entry.classList.remove('drop');
      importInto(w, e.dataTransfer?.files?.[0], error);
    });
  }
  return entry;
}
/** Redraws one workspace's entry in place (its caret and items), leaving the rest of the list alone. */
const refreshRow = (dir) => {
  const old = [...document.querySelectorAll('.entry')].find((el) => el.dataset.path === dir);
  if (old) old.replaceWith(old.redraw());
};
/** How many items show before "Show all"; workspaces whose whole list was asked for. */
const ITEMS_SHOWN = 8;
const allItems = new Set();
function itemList(w, error, hits = null) {
  const box = h('div', { class: 'items' });
  const item = (it) => {
    const isNew = isFresh(w.path, it.id);
    // The panel's CSP refuses style attributes; a colour set through CSSOM is allowed.
    const dot = h('span', { class: 'item-dot' });
    dot.style.background = w.framework?.color ?? 'currentColor';
    const go = () => {
      fresh.delete(`${w.path}\n${it.id}`);
      return w.added ? openWorkspace(w, it.route) : take(w, error, it.route)();
    };
    return h('button', { class: isNew ? 'item fresh' : 'item', title: it.title ? `${it.title}\n${it.id}` : it.id, onclick: go },
      dot,
      h('span', { class: 'item-name' }, it.title ?? breakable(it.id)),
      h('span', { class: 'item-when', title: it.modifiedAt ? new Date(it.modifiedAt).toLocaleString() : '' }, isNew ? T.items.updated : agoShort(it.modifiedAt)));
  };
  const fill = (items) => {
    if (hits) items = hits;
    if (!items.length) return box.replaceChildren(h('div', { class: 'item-none' }, T.items.none));
    const all = allItems.has(w.path) || items.length <= ITEMS_SHOWN + 2;
    const rows = (all ? items : items.slice(0, ITEMS_SHOWN)).map(item);
    // replaceChildren, unlike h(), writes a null as the text "null": add "Show all" only when needed.
    if (!all) rows.push(h('button', { class: 'item item-more', onclick: () => { allItems.add(w.path); fill(items); } }, T.items.all.replace('{n}', String(items.length))));
    box.replaceChildren(...rows);
  };
  if (hits || itemsOf.has(w.path)) fill(itemsOf.get(w.path) ?? []);
  else {
    box.append(h('div', { class: 'item-none' }, '…'));
    api(`/api/items?path=${encodeURIComponent(w.path)}`).then((d) => { itemsOf.set(w.path, d.items ?? []); fill(d.items ?? []); }, () => fill([]));
  }
  return box;
}

function workspaceRow(w, home, error, caret, badge = '') {
  const open = w.added ? () => openWorkspace(w) : take(w, error);
  const running = w.server?.state === 'ready';
  const parent = tidy(parentOf(w.path), home);
  const actions = h('div', { class: 'actions' },
    iconButton('more', T.more, (e) => {
      e.stopPropagation();
      rowMenu(e.currentTarget, w, open, error);
    }),
  );
  return h('div', { class: 'row', role: 'button', tabindex: '0', title: w.path, onclick: open,
    onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()) },
    caret,
    h('span', { class: 'tile' }, h('img', { src: w.framework?.icon ?? 'icons/logo.svg', alt: '' }), running ? h('span', { class: 'live', title: T.running }) : null),
    h('div', { class: 'text' },
      h('div', { class: 'name' }, breakable(w.name), badge ? h('span', { class: 'fresh-badge', title: badge }, badge) : null),
      h('div', { class: 'sub' }, h('span', { class: 'kind' }, T.kinds[w.framework?.id] ?? ''), h('span', { class: 'where' }, h('bdi', {}, parent)), h('span', { class: 'when-inline' }, ago(w.modifiedAt))),
    ),
    // Time and actions share one right-aligned cell: hovering swaps one for the other.
    h('div', { class: 'end' },
      h('span', { class: 'when', title: w.modifiedAt ? new Date(w.modifiedAt).toLocaleString() : '' }, agoShort(w.modifiedAt)),
      actions,
    ),
  );
}

// ---------- the setup guide ----------

/**
 * For someone new: a welcome, then three steps (Node.js, what to make, where),
 * then the workspace is made for them and the list follows. Shown until it is
 * finished or skipped; never once the list has anything in it.
 */
const ST = T.setup;
/** The folders the host has open (file:// URIs), for where a new workspace goes. */
let projectUris = [];
/** What the guide has chosen so far, kept as its steps go back and forth. */
const choice = { kind: 'open-doc', name: '', parent: '', project: false, home: '', names: {} };
/** Set while the guide asked the host for a folder: a picked folder is then where, not a workspace. */
let pickingParent = null;
/**
 * Whether this person needs the guide, asked once as the page loads. Until that answer
 * and while the guide shows (`guiding`), the host's messages must not swap in the list.
 */
const needsGuide = SINGLE ? Promise.resolve(false) : api('/api/setup').then((d) => !d.done, () => false);
let guiding = false;
/** The guide was opened from the list's New workspace button: Back on its first step returns there. */
let guideFromList = false;
let guideFinished = false;
const holdForGuide = async () => guiding || (!guideFinished && (await needsGuide));

const openLink = (url) => {
  if (HOST === 'vscode') window.parent.postMessage({ type: 'open-help', url }, '*');
  else window.open(url, '_blank', 'noopener');
};

function setupFrame(step, title, lede, body, foot, badge = null) {
  guiding = true;
  current = null;
  app.replaceChildren(
    h('div', { class: 'setup' },
      badge,
      step ? h('div', { class: 'setup-step' }, h('div', { class: 'dots' }, [1, 2, 3].map((n) => h('span', { class: n <= step ? 'on' : '' }))), ST.step(step)) : null,
      h('h1', {}, title),
      lede ? h('p', { class: 'lede' }, lede) : null,
      body,
      foot ? h('div', { class: 'setup-foot' }, foot) : null,
    ),
  );
}

const setupButton = (label, onclick, cls = 'btn primary big') => h('button', { class: cls, onclick }, label);

async function finishSetup() {
  guiding = false;
  guideFinished = true;
  await api('/api/setup/done', {}).catch(() => {});
  // The project's workspaces, skipped while the guide showed.
  if (projectUris.length) inProject = await api('/api/discover', { uris: projectUris }).then((d) => d.workspaces, () => []);
  // The list shows here; in VS Code with openIn: editor the extension moves it to an editor tab.
  if (HOST === 'vscode') window.parent.postMessage({ type: 'setup-done' }, '*');
  showHome();
}

function setupWelcome() {
  setupFrame(0, ST.welcome, ST.lede,
    // What there is to make, shown rather than told.
    h('div', { class: 'kind-strip', 'aria-hidden': 'true' }, Object.keys(T.kinds).map((id) =>
      h('span', {}, h('img', { src: `icons/${id}.svg`, alt: '' }), T.kinds[id]),
    )),
    [setupButton(ST.begin, setupCheck), h('p', { class: 'promise' }, ST.promise), setupButton(ST.skip, finishSetup, 'link')],
    h('img', { class: 'setup-logo', src: 'icons/logo.svg', alt: '' }),
  );
}

async function setupCheck() {
  const status = h('div', { class: 'check-row' }, h('div', { class: 'spinner small' }), ST.checking);
  const help = h('div', { class: 'setup-help' });
  const next = setupButton(ST.next, setupKind);
  next.disabled = true;
  setupFrame(1, ST.checkTitle, ST.checkLede, h('div', { class: 'setup-body' }, status, help),
    [next, setupButton(ST.back, () => (guideFromList ? (guiding = false, guideFromList = false, showHome()) : setupWelcome()), 'link')]);
  let tools;
  try {
    tools = await api('/api/setup/check', {});
  } catch {
    tools = { node: null, npm: false };
  }
  if (tools.node && tools.npm) {
    status.replaceChildren(h('span', { class: 'ok' }, icon('check')), ST.nodeOk(tools.node));
    next.disabled = false;
    next.focus();
    return;
  }
  status.replaceChildren(h('span', { class: 'bad' }, icon('alert')), ST.nodeMissing);
  help.replaceChildren(
    h('p', {}, ST.nodeHow),
    h('div', { class: 'setup-row' },
      setupButton(ST.download, () => openLink('https://nodejs.org/'), 'btn primary'),
      setupButton(ST.recheck, setupCheck, 'btn'),
    ),
  );
}

function setupKind() {
  const kinds = Object.keys(T.kinds);
  const cards = kinds.map((id) =>
    h('button', { class: id === choice.kind ? 'kind-card on' : 'kind-card', role: 'radio', 'aria-checked': String(id === choice.kind),
      onclick: () => { choice.kind = id; choice.name = ''; setupKind(); } },
      h('img', { src: `icons/${id}.svg`, alt: '' }),
      h('span', { class: 'kind-text' }, h('strong', {}, T.kinds[id]), h('span', {}, ST.about[id])),
      h('span', { class: 'tick' }, icon('check')),
    ),
  );
  setupFrame(2, ST.kindTitle, ST.kindLede, h('div', { class: 'kinds', role: 'radiogroup' }, cards),
    [setupButton(ST.next, () => setupPlace()), setupButton(ST.back, setupCheck, 'link')]);
}

async function setupPlace(parent) {
  const error = h('div', { class: 'error', role: 'alert' });
  let place;
  try {
    place = await api('/api/setup/place', { uris: projectUris, ...(parent ? { parent } : {}) });
  } catch (e) {
    place = null;
    error.textContent = message(e);
  }
  if (place) {
    Object.assign(choice, { parent: place.parent, project: place.project, home: place.home, names: place.names });
    if (!choice.name || parent) choice.name = place.names[choice.kind];
  }
  const input = h('input', { type: 'text', value: choice.name, spellcheck: 'false', 'aria-label': ST.name, maxlength: '64' });
  const target = h('code', {});
  const sep = choice.parent.includes('\\') ? '\\' : '/';
  const show = () => (target.textContent = tidy(`${choice.parent}${sep}${input.value.trim()}`, choice.home));
  input.addEventListener('input', () => { choice.name = input.value.trim(); error.textContent = ''; show(); });
  show();
  const where = h('div', { class: 'where-box' }, h('span', {}, h('bdi', {}, tidy(choice.parent, choice.home))));
  const change = setupButton(ST.change, () => {
    if (HOST === 'vscode') {
      pickingParent = true;
      return window.parent.postMessage({ type: 'pick-folder' }, '*');
    }
    // No folder picker outside VS Code: the place becomes a box to type a path in.
    const box = h('input', { type: 'text', value: choice.parent, spellcheck: 'false', 'aria-label': ST.where });
    box.addEventListener('change', () => setupPlace(box.value.trim()));
    where.replaceChildren(box);
    box.focus();
  }, 'btn');
  const create = setupButton(ST.create, () => setupMake(error));
  setupFrame(3, ST.placeTitle, ST.placeLede,
    h('div', { class: 'setup-body form' },
      h('label', {}, h('span', {}, ST.name), input),
      h('div', { class: 'field' }, h('span', {}, ST.where), h('div', { class: 'where-line' }, where, change)),
      choice.project ? h('p', { class: 'note' }, icon('check'), ST.inProject) : null,
      h('div', { class: 'field' }, h('span', {}, ST.willCreate), target),
      error,
    ),
    [create, setupButton(ST.back, setupKind, 'link')]);
  input.addEventListener('keydown', (e) => e.key === 'Enter' && create.click());
}

async function setupMake(error) {
  let started;
  try {
    started = await api('/api/create', { framework: choice.kind, name: choice.name, parent: choice.parent });
  } catch (e) {
    error.textContent = message(e);
    return;
  }
  const rows = Object.fromEntries(['init', 'install', 'done'].map((k) => [k, h('li', {}, h('span', { class: 'mark' }), ST.steps[k])]));
  const log = h('pre', { class: 'setup-log' });
  const details = h('details', {}, h('summary', {}, ST.details), log);
  const foot = h('div', { class: 'setup-row' });
  setupFrame(0, ST.making, ST.makingLede, h('div', { class: 'setup-body' }, h('ol', { class: 'progress' }, Object.values(rows)), details), foot);
  const mark = (step) => {
    const order = ['init', 'install', 'done'];
    for (const k of order) {
      const i = order.indexOf(k);
      const at = order.indexOf(step);
      rows[k].className = i < at ? 'done' : i === at ? 'now' : '';
      rows[k].querySelector('.mark').replaceChildren(i < at ? icon('check') : i === at ? h('span', { class: 'spinner small' }) : '');
    }
  };
  let status = started;
  while (status.state === 'installing') {
    mark(status.step ?? 'init');
    log.textContent = status.log ?? '';
    await new Promise((r) => setTimeout(r, 1000));
    status = await api('/api/create/status', { path: started.path }).catch(() => ({ state: 'failed', log: '' }));
  }
  log.textContent = status.log ?? '';
  if (status.state !== 'done') {
    rows[status.step ?? 'init'].className = 'bad';
    rows[status.step ?? 'init'].querySelector('.mark').replaceChildren(icon('alert'));
    details.open = true;
    foot.replaceChildren(h('div', { class: 'error' }, ST.failed), setupButton(ST.tryAgain, () => setupPlace(), 'btn primary'));
    return;
  }
  mark('done');
  rows.done.className = 'done';
  rows.done.querySelector('.mark').replaceChildren(icon('check'));
  setupReady(started.path);
}

function setupReady(dir) {
  // Under a folder the editor has open (the place step chose it when there was one).
  const inside = choice.project && (dir === choice.parent || dir.startsWith(choice.parent));
  const prompt = ST.prompts[choice.kind](choice.name);
  const needsFolder = HOST === 'vscode' && !inside;
  setupFrame(0, ST.readyTitle, ST.readyLede(T.kinds[choice.kind]),
    h('div', { class: 'setup-body' },
      h('p', {}, ST.tryPrompt),
      copyLine(prompt, 'prompt'),
      needsFolder ? h('p', { class: 'note warn' }, icon('alert'), ST.openFolderLede) : null,
    ),
    needsFolder
      ? [setupButton(ST.openFolder, async () => {
          await api('/api/setup/done', {}).catch(() => {});
          window.parent.postMessage({ type: 'open-folder-here', path: dir }, '*');
        }), setupButton(ST.later, finishSetup, 'link')]
      : [setupButton(ST.start, finishSetup)],
    h('div', { class: 'ready-mark' }, icon('check')),
  );
}

// ---------- one workspace ----------

/** How large the workspace is drawn: one setting for every workspace, remembered per viewer. */
const ZOOMS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
const ZOOM_KEY = 'costaff-workspace:zoom';
const LIST_ZOOM_KEY = 'costaff-workspace:list-zoom';
const stepZoom = (z, d) => ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(z) + d))];
let listZoom = (() => {
  try {
    const z = Number(localStorage.getItem('costaff-workspace:list-zoom'));
    return [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5].includes(z) ? z : 1;
  } catch {
    return 1;
  }
})();
let zoom = (() => {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY));
    return ZOOMS.includes(z) ? z : 1;
  } catch {
    return 1;
  }
})();

let opening = 0;
/** Opens a workspace; `route`: one item's page in it (a document, a deck) instead of its home. */
async function openWorkspace(w, route) {
  if (TABS) {
    // The extension opens (or brings forward) the workspace's tab; closing it stops the server.
    window.parent.postMessage({ type: 'open-workspace', path: w.path, name: w.name, frameworkId: w.framework?.id ?? w.frameworkId, route }, '*');
    return;
  }
  if (route) pendingRoute = route;
  const ticket = ++opening;
  remember(w.path);
  current = w.path;
  const stage = h('div', { class: 'stage' });
  let frame = null;
  let url = null;
  let direct = null;
  const external = iconButton('external', T.external, () => {
    if (!direct) return;
    if (HOST === 'vscode') window.parent.postMessage({ type: 'open-external', url: direct }, '*');
    else window.open(direct, '_blank', 'noopener');
  });
  // The bridge in a proxied workspace asks for the clipboard; the extension has it.
  const relay = (event) => {
    if (!frame || event.source !== frame.contentWindow || !url || event.origin !== new URL(url).origin) return;
    const { type, id, text } = event.data ?? {};
    if (type === 'costaff-bridge:open' && typeof event.data.url === 'string' && direct) {
      // The same page on the dev server itself (not the proxy), in the person's browser.
      let target;
      try {
        const asked = new URL(event.data.url);
        if (asked.origin !== new URL(url).origin) return;
        target = new URL(asked.pathname + asked.search + asked.hash, direct).href;
      } catch {
        return;
      }
      if (HOST === 'vscode') window.parent.postMessage({ type: 'open-external', url: target }, '*');
      else window.open(target, '_blank', 'noopener');
      return;
    }
    if (HOST !== 'vscode') return;
    if (type === 'costaff-bridge:read') {
      frameRead = { id, frame: frame.contentWindow, origin: event.origin };
      window.parent.postMessage({ type: 'read-clipboard' }, '*');
    } else if (type === 'costaff-bridge:write' && typeof text === 'string') {
      window.parent.postMessage({ type: 'write-clipboard', text }, '*');
    }
  };
  window.addEventListener('message', relay);
  const unrelay = () => window.removeEventListener('message', relay);
  const reload = iconButton('reload', T.reload, () => (frame ? frame.setAttribute('src', url) : start()));
  goToRoute = (route) => {
    if (frame && url) frame.setAttribute('src', pageAt(url, route));
    else pendingRoute = route;
  };
  // The frame is drawn larger or smaller by scaling it, with its size divided to fill the stage.
  const level = h('button', { class: 'zoom-level', title: T.zoomReset, 'aria-label': T.zoomReset });
  // Filled once the workspace shows, when its framework has a newer version on npm.
  const updateSlot = h('span', { class: 'update-slot' });
  const setZoom = (z) => {
    zoom = z;
    stage.style.setProperty('--z', String(z));
    level.textContent = `${Math.round(z * 100)}%`;
    out.disabled = z === ZOOMS[0];
    inn.disabled = z === ZOOMS[ZOOMS.length - 1];
    try {
      localStorage.setItem(ZOOM_KEY, String(z));
    } catch {
      // No storage: the level lasts until the panel reloads.
    }
  };
  const step = (d) => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + d))]);
  const out = iconButton('minus', T.zoomOut, () => step(-1));
  const inn = iconButton('plus', T.zoomIn, () => step(1));
  level.addEventListener('click', () => setZoom(1));
  setZoom(zoom);
  app.replaceChildren(
    h('div', { class: 'bar' },
      SINGLE ? null : iconButton('back', T.back, () => { opening++; unrelay(); showHome(); }),
      h('div', { class: 'title' }, h('img', { src: w.framework?.icon ?? 'icons/logo.svg', alt: '' }), h('span', { title: w.path }, w.name)),
      updateSlot,
      h('div', { class: 'zoom' }, out, level, inn),
      reload,
      external,
    ),
    stage,
  );

  async function start() {
    frame = null;
    stage.replaceChildren(h('div', { class: 'state' }, h('div', { class: 'spinner' }), T.starting));
    try {
      // Framed through the proxy, whose bridge brings the host's theme (and in VS Code the clipboard).
      // `direct` is the dev server's own address, for the browser.
      ({ url, direct } = await api('/api/open', { path: w.path, via: 'proxy' }));
      if (ticket !== opening) return;
      // The bridge in the workspace reads its settings from the frame's name, before the page's scripts.
      const settings = { framework: w.framework?.id ?? w.frameworkId, theme: hostTheme(), clipboard: HOST === 'vscode' };
      const first = pageAt(url, pendingRoute);
      pendingRoute = null;
      frame = h('iframe', { src: first, title: w.name, name: `costaff:${JSON.stringify(settings)}`, allow: 'clipboard-read; clipboard-write' });
      shownFrame = { win: () => frame?.contentWindow, origin: new URL(url).origin };
      checkVersion();
      stage.replaceChildren(frame);
    } catch (e) {
      if (ticket !== opening) return;
      if (e.code === 'not_installed') return offerInstall();
      stage.replaceChildren(
        h('div', { class: 'state' },
          h('div', { class: 'error' }, message(e)),
          e.log ? h('pre', {}, e.log) : null,
          h('button', { class: 'btn', onclick: start }, T.retry),
        ),
      );
    }
  }

  /** Packages missing: one button runs the workspace's package manager, then opens it. */
  function offerInstall(problem) {
    stage.replaceChildren(
      h('div', { class: 'state' },
        h('div', {}, T.errors.not_installed),
        problem ?? null,
        h('button', { class: 'btn primary', onclick: install }, T.install),
      ),
    );
  }

  /**
   * Runs a package job (install, update) in the server and shows how it goes;
   * on success the workspace (re)starts, else `failed` gets the log.
   */
  async function job(endpoint, label, failed) {
    frame = null;
    const note = h('div', {}, '');
    const log = h('pre', { class: 'live' });
    stage.replaceChildren(h('div', { class: 'state' }, h('div', { class: 'spinner' }), note, log));
    let status;
    try {
      status = await api(endpoint, { path: w.path });
    } catch (e) {
      if (ticket === opening) failed(h('div', { class: 'error' }, message(e)));
      return;
    }
    // The job runs on in the server; ask how it goes until it ends.
    while (status.state === 'installing') {
      if (ticket !== opening) return;
      note.textContent = label(status);
      log.textContent = status.log;
      await new Promise((r) => setTimeout(r, 1000));
      status = await api('/api/install/status', { path: w.path }).catch(() => ({ state: 'failed', log: '' }));
    }
    if (ticket !== opening) return;
    if (status.state === 'done') return start();
    failed(status.log ? h('pre', {}, status.log) : null);
  }

  const install = () =>
    job('/api/install', (s) => T.installing(s.manager), (problem) => offerInstall(h('div', {}, h('div', { class: 'error' }, T.installFailed), problem)));

  /** A newer framework on npm: a small button in the bar that updates it and restarts the workspace. */
  async function checkVersion() {
    let v;
    try {
      v = await api('/api/version', { path: w.path });
    } catch {
      return;
    }
    if (ticket !== opening || !v.outdated) return updateSlot.replaceChildren();
    const update = () => {
      updateSlot.replaceChildren();
      job('/api/update', () => T.updating(v.name, v.latest), (problem) =>
        stage.replaceChildren(h('div', { class: 'state' }, h('div', { class: 'error' }, T.updateFailed), problem, h('button', { class: 'btn', onclick: start }, T.retry))),
      );
    };
    updateSlot.replaceChildren(
      h('button', { class: 'update-pill', title: T.updateTo(v.name, v.version, v.latest), onclick: update }, icon('upgrade'), T.newVersion(v.latest)),
    );
  }

  start();
}

// ---------- the host's theme, for the workspace ----------

/** The frame showing a workspace now, told when the host's theme changes. */
let shownFrame = null;
let lastTheme = null;
/** 'light' or 'dark' once the host has sent its theme (by its background), else null: the system decides. */
function hostTheme() {
  const vars = document.documentElement.style;
  if (!vars.getPropertyValue('--background') && !vars.getPropertyValue('--vscode-editor-background')) return null;
  const rgb = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
  if (rgb.length < 3) return null;
  const [r, g, b] = rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? 'dark' : 'light';
}

// ---------- clipboard inside VS Code ----------

// VS Code keeps the clipboard from this page: its webview frame grants no
// clipboard permission and runs ⌘V in a document above this one. The
// extension, though, has VS Code's own clipboard; ask it to read and write.
let pasteTarget = null;
/** A read the workspace's bridge asked for, answered when the clipboard text comes back. */
let frameRead = null;
const isTextBox = (el) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
function pasteInto(el, text) {
  if (!isTextBox(el) || !text) return;
  el.setRangeText(text, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, 'end');
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
if (HOST === 'vscode') {
  window.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
    const el = document.activeElement;
    if (!isTextBox(el)) return;
    const key = e.key.toLowerCase();
    const selected = el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
    if (key === 'v') {
      e.preventDefault();
      pasteTarget = el;
      window.parent.postMessage({ type: 'read-clipboard' }, '*');
    } else if ((key === 'c' || key === 'x') && selected) {
      e.preventDefault();
      window.parent.postMessage({ type: 'write-clipboard', text: selected }, '*');
      if (key === 'x') {
        el.setRangeText('', el.selectionStart, el.selectionEnd, 'end');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  });
}

// ---------- messages from Antigravity ----------

// The host posts `theme-change` (CSS variables) and `workspace-change` (the
// selected project folders as file:// URIs) to this frame. Only the parent is
// listened to.
const reported = new Set();
const report = (type, keys) => {
  if (reported.has(type)) return;
  reported.add(type);
  api('/api/host', { type, keys }).catch(() => {});
};

window.addEventListener('message', async (event) => {
  if (window.parent === window || event.source !== window.parent) return;
  const { type, payload } = event.data ?? {};
  if (type === 'go' && typeof payload?.route === 'string') {
    goToRoute?.(payload.route);
  } else if (type === 'theme-change') {
    const vars = payload?.cssVariables ?? {};
    for (const [k, v] of Object.entries(vars)) {
      // Plain values only: a colour or a font, never url(…), which would load something.
      if (typeof k === 'string' && k.startsWith('--') && typeof v === 'string' && v.length < 300 && !/url\(|image|expression|[;{}<>\\]/i.test(v)) {
        document.documentElement.style.setProperty(k, v);
      }
    }
    report('theme-change', Object.keys(vars));
    const theme = hostTheme();
    if (theme && theme !== lastTheme) {
      lastTheme = theme;
      const win = shownFrame?.win();
      if (win) win.postMessage({ type: 'costaff-bridge:theme', theme }, shownFrame.origin);
    }
  } else if (type === 'clipboard-text' && typeof payload?.text === 'string') {
    // The answer to read-clipboard: to the workspace's bridge if it asked, else into the box that did.
    if (frameRead) {
      frameRead.frame.postMessage({ type: 'costaff-bridge:text', id: frameRead.id, text: payload.text }, frameRead.origin);
      frameRead = null;
    } else if (pasteTarget && pasteTarget === document.activeElement) {
      pasteInto(pasteTarget, payload.text);
    }
    pasteTarget = null;
  } else if (type === 'refresh') {
    // The host saw something change (a workspace tab opened or closed): reload the list now.
    if (current === null && !guiding) refreshHome?.();
  } else if (type === 'picked-folder' && typeof payload?.path === 'string' && pickingParent) {
    pickingParent = null;
    setupPlace(payload.path);
  } else if (type === 'picked-folder' && typeof payload?.path === 'string') {
    if (!pickPending) return;
    pickPending = false;
    try {
      openWorkspace(await api('/api/workspaces/add', { path: payload.path }));
    } catch (e) {
      const error = document.querySelector('.home .error');
      if (error) error.textContent = message(e);
    }
  } else if (type === 'workspace-change') {
    const uris = Array.isArray(payload?.workspaceUris) ? payload.workspaceUris : [];
    projectUris = uris.filter((u) => typeof u === 'string').slice(0, 10);
    report('workspace-change', [String(uris.length)]);
    // The guide stays put while it runs; the list shows the project once it is done.
    if (await holdForGuide()) return;
    try {
      ({ workspaces: inProject } = await api('/api/discover', { uris }));
    } catch {
      inProject = [];
    }
    if (guiding) return;
    // The project is itself a workspace you have opened here before: show it. A new one
    // waits for a click, since opening starts its dev server (its own code).
    const exact = inProject.find((w) => w.exact);
    let known = false;
    if (exact && current !== exact.path) {
      known = await api('/api/workspaces').then((d) => d.workspaces.some((x) => x.path === exact.path), () => false);
    }
    // In VS Code that would open a tab on every folder change: there the list just shows it.
    if (known && !TABS) take(exact)();
    else if (current === null) (refreshHome ?? showHome)();
  }
});

// A workspace tab in VS Code: open its one workspace, adding it first if it is new here.
// Otherwise, come back to the workspace that was open when the panel was last shown.
(async () => {
  if (SINGLE) {
    try {
      const { workspaces } = await api('/api/workspaces');
      const w = workspaces.find((x) => x.path === SINGLE) ?? (await api('/api/workspaces/add', { path: SINGLE }));
      return openWorkspace(w);
    } catch (e) {
      app.replaceChildren(h('div', { class: 'state' }, h('div', { class: 'error' }, message(e))));
      return;
    }
  }
  // Someone new: the guide first, until it is finished or skipped.
  if (await needsGuide) return setupWelcome();
  if (TABS) return showHome();
  let last = null;
  try {
    last = localStorage.getItem(LAST);
  } catch {
    // No storage: start on the list.
  }
  if (last) {
    try {
      const { workspaces } = await api('/api/workspaces');
      const w = workspaces.find((x) => x.path === last);
      if (w) return openWorkspace(w);
    } catch {
      // Fall through to the list.
    }
  }
  showHome();
})();
})();
