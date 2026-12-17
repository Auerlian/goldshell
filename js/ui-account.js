'use strict';
/* =========================================================
   Goldshell – signed-in features: sign-in screen, account settings,
   receiving bank account, email, import, group join, real confirmation
   and invite links, VietQR payments, web push and AI consent.
   Demo mode (no account) keeps the original simulated flows.
   ========================================================= */

/* ---------------- sign-in ---------------- */
function renderSignIn() {
  $('#main').innerHTML = ''; $('#nav').innerHTML = '';
  $('#layer').classList.remove('open');
  const err = sessionStorage.getItem('gs.loginError');
  const o = $('#onb'); o.classList.add('open');
  o.innerHTML = `<div class="onb-in">
      <div class="onb-art">${shelly(170, 'happy', 'bob')}<div class="onb-glow"></div></div>
      <h1 class="onb-brand">Goldshell</h1>
      <p class="onb-tag">Nợ nhỏ, nợ to. Shelly nhớ cho.<br><span>Small debts. Big peace of mind.</span></p>
      <div class="seg sm center-seg"><button class="${preLang() === 'vi' ? 'on' : ''}" data-act="preLang" data-l="vi">🇻🇳 VI</button><button class="${preLang() === 'en' ? 'on' : ''}" data-act="preLang" data-l="en">🇬🇧 EN</button></div>
      ${err ? `<div class="banner-note mt12">${L('Đăng nhập chưa thành công, bạn thử lại nhé.', 'Sign-in didn\'t work, please try again.')}</div>` : ''}
      <div class="onb-langs">
        <button class="btn btn-google btn-block" data-act="googleLogin"><svg class="g-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.4 0 20.1 0 24s1 7.6 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg> ${L('Đăng nhập với Google', 'Sign in with Google')}</button>
        <button class="btn btn-ghost btn-block" data-act="startDemo">${L('Dùng thử với dữ liệu mẫu', 'Try it with sample data')}</button>
      </div>
      <p class="tiny muted center">${L('Goldshell chỉ nhận tên, email và ảnh đại diện Google của bạn. Không bao giờ hỏi mật khẩu hay mã OTP ngân hàng.', 'Goldshell only receives your Google name, email and profile picture. It never asks for bank passwords or OTPs.')}</p>
      <p class="tiny muted center"><a href="/privacy">${L('Chính sách quyền riêng tư', 'Privacy policy')}</a></p>
    </div>`;
  sessionStorage.removeItem('gs.loginError');
}

/* ---------------- email ---------------- */
const validEmail = e => typeof e === 'string' && e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const normEmail = e => String(e || '').trim().toLowerCase();
const emailError = e => e.code === 'daily_limit' ? L('Hôm nay bạn đã gửi đủ số email cho phép', 'You\'ve reached today\'s email limit') : L('Chưa gửi được email, thử lại sau', 'Couldn\'t send the email, try again later');

/* ---------------- profile: account section ---------------- */
function bankLabel(b) {
  if (!b || !b.bin || !b.account) return '';
  const bk = bankByBin(b.bin);
  return `${bk ? bk[1] : b.bin} · ${b.account}`;
}
function accountSection(item) {
  const p = S.profile || {};
  const myBank = { bin: p.bank_bin, account: p.bank_account };
  return `<div class="set-group"><div class="set-title">${L('Tài khoản', 'Account')}</div>
      <div class="set-row static"><span class="set-ico">${I.mail}</span><span class="row-main"><b>${L('Email', 'Email')}</b><span class="row-meta">${esc(p.email || '—')} · ${L('từ Google', 'from Google')}</span></span></div>
      ${item('bankSheet', I.qr, L('Tài khoản nhận tiền (VietQR)', 'Receiving account (VietQR)'), bankLabel(myBank) || L('Để bạn bè trả bạn bằng mã QR', 'So friends can pay you by QR'))}
      ${item('signOut', I.back, L('Đăng xuất', 'Sign out'))}
      ${item('signOutAll', I.lock, L('Đăng xuất khỏi mọi thiết bị', 'Sign out of all devices'))}
      <button class="set-row danger" data-act="deleteAccount"><span class="set-ico">${I.trash}</span><span class="row-main"><b>${L('Xoá tài khoản', 'Delete account')}</b><span class="row-meta">${L('Xoá vĩnh viễn tài khoản và dữ liệu', 'Permanently deletes your account and data')}</span></span></button>
    </div>`;
}
function bankFields(b = {}) {
  return `<div class="field"><label>${L('Ngân hàng', 'Bank')}</label><select class="inp" id="bkBin"><option value="">${L('Chọn ngân hàng', 'Choose a bank')}</option>${VN_BANKS.map(([bin, short]) => `<option value="${bin}" ${b.bin === bin ? 'selected' : ''}>${esc(short)}</option>`).join('')}</select></div>
    <div class="field"><label>${L('Số tài khoản', 'Account number')}</label><input class="inp" id="bkAcc" inputmode="numeric" value="${esc(b.account || '')}" maxlength="19"></div>
    <div class="field"><label>${L('Tên chủ tài khoản', 'Account holder name')}</label><input class="inp" id="bkName" value="${esc(b.name || '')}" placeholder="NGUYEN VAN A" maxlength="50"></div>`;
}
function readBankFields() {
  const bin = $('#bkBin').value, account = $('#bkAcc').value.replace(/\s/g, ''), name = VietQR.cleanMemo($('#bkName').value).slice(0, 50);
  if (!VietQR.validBin(bin) || !VietQR.validAccount(account)) { toast(L('Chọn ngân hàng và nhập số tài khoản hợp lệ', 'Choose a bank and enter a valid account number')); return null; }
  return { bin, account, name };
}
function bankSheet() {
  const p = S.profile || {};
  openSheet(`<h2 class="sheet-title">${L('Tài khoản nhận tiền', 'Receiving account')}</h2>
    <p class="muted">${L('Bạn bè trong nhóm và người mở link xác nhận sẽ thấy mã VietQR này để trả bạn. Goldshell không bao giờ hỏi mật khẩu ngân hàng.', 'Group members and people opening your confirmation links see this VietQR code to pay you. Goldshell never asks for bank passwords.')}</p>
    ${bankFields({ bin: p.bank_bin, account: p.bank_account, name: p.bank_name })}
    <button class="btn btn-gold btn-block mt12" data-act="saveBank">${L('Lưu', 'Save')}</button>
    ${p.bank_account ? `<button class="btn btn-ghost btn-block mt8" data-act="clearBank">${L('Gỡ tài khoản', 'Remove account')}</button>` : ''}`);
}

/* ---------------- import after first sign-in ---------------- */
function importSheet() {
  const d = Cloud.demoData(); if (!d) return;
  openSheet(`<h2 class="sheet-title">${L('Mang dữ liệu sang tài khoản?', 'Bring your data into your account?')}</h2>
    <p class="muted">${L(`Máy này có ${d.count} bản ghi bạn đã tạo trong bản dùng thử (không tính dữ liệu mẫu). Bạn muốn lưu chúng vào tài khoản không?`, `This device has ${d.count} records you created in the trial (sample data excluded). Save them to your account?`)}</p>
    <button class="btn btn-gold btn-block mt12" data-act="doImport">${L('Nhập dữ liệu', 'Import')}</button>
    <button class="btn btn-ghost btn-block mt8" data-act="closeSheet">${L('Bắt đầu mới', 'Start fresh')}</button>`);
}

/* ---------------- group join (from an invite link) ---------------- */
async function joinFlow(code) {
  let pv;
  try { pv = await Cloud.previewJoin(code); } catch (e) { pv = null; }
  if (!pv) return toast(L('Link mời không hợp lệ hoặc đã hết hạn', 'This invite link is invalid or expired'));
  if (S.groups.some(g => g.id === pv.id)) { push('group', { id: pv.id }); return; }
  UI.join = { code };
  openSheet(`<h2 class="sheet-title">${esc(pv.emoji)} ${esc(pv.name)}</h2>
    <p class="muted">${L('Bạn được mời vào nhóm này. Bạn là ai trong danh sách?', 'You\'ve been invited to this group. Which one is you?')}</p>
    <div class="pick-list">${pv.placeholders.map(m => `<button class="pick" data-act="joinAs" data-id="${esc(m.id)}">${avatar(m.name, 34)}<span>${esc(m.name)}</span>${I.right}</button>`).join('')}
      <button class="pick" data-act="joinAs"><span class="set-ico">${I.plus}</span><span>${L('Tôi không có trong danh sách', 'I\'m not on the list')}</span>${I.right}</button></div>`);
}

/* ---------------- real links ---------------- */
async function shareOrCopy(url, text) {
  if (navigator.share) { try { await navigator.share({ title: 'Goldshell', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copyText(text ? `${text} ${url}` : url);
}
async function confirmLinkSheet(recId) {
  const r = findInf(recId); if (!r) return;
  openSheet(`<div class="center-col pad"><div class="spinner"></div><p class="muted">${L('Đang tạo link…', 'Creating link…')}</p></div>`);
  try {
    const url = await Cloud.confirmLink(recId);
    UI.shareUrl = url; UI.shareText = r.dir === 'in'
      ? L(`${S.user.name || 'Mình'} ghi lại khoản ${vnd(r.amount)} (${tx(r.desc)}). Bạn xác nhận giúp nhé:`, `${S.user.name || 'I'} recorded ${vnd(r.amount)} (${tx(r.desc)}). Please confirm:`)
      : L(`Mình ghi lại khoản mình nợ bạn ${vnd(r.amount)} (${tx(r.desc)}). Bạn kiểm tra giúp nhé:`, `I recorded that I owe you ${vnd(r.amount)} (${tx(r.desc)}). Please check:`);
    setSheet(`<h2 class="sheet-title">${L('Gửi link xác nhận', 'Send confirmation link')}</h2>
      <p class="muted">${L(`${esc(r.person)} mở link để xác nhận – không cần tài khoản. Link hết hạn sau 30 ngày.`, `${esc(r.person)} opens the link to confirm – no account needed. The link expires in 30 days.`)}</p>
      <div class="link-box"><span>${esc(url)}</span><button class="btn btn-sm btn-dark" data-act="copyLink" data-url="${esc(url)}">${L('Sao chép', 'Copy')}</button></div>
      <button class="btn btn-gold btn-block mt12" data-act="shareUrl">${I.link} ${L('Gửi qua Zalo, Messenger…', 'Send via Zalo, Messenger…')}</button>
      <div class="field mt16"><label>${L(`Hoặc gửi email cho ${esc(r.person)}`, `Or email ${esc(r.person)}`)}</label><div class="inline"><input class="inp" id="cfEmail" type="email" inputmode="email" autocomplete="email" value="${esc(r.email || '')}" placeholder="ten@gmail.com"><button class="btn btn-dark" data-act="emailConfirm" data-id="${esc(r.id)}">${I.mail}</button></div></div>
      <p class="tiny muted mt8">${L('Khi bạn ấy trả lời, khoản này sẽ tự cập nhật.', 'When they answer, this record updates automatically.')}</p>`);
  } catch (e) {
    setSheet(`<h2 class="sheet-title">${L('Chưa tạo được link', 'Couldn\'t create the link')}</h2><p class="muted">${L('Kiểm tra kết nối mạng rồi thử lại.', 'Check your connection and try again.')}</p>`);
  }
}
async function groupInviteSheet(gid) {
  const g = findGroup(gid); if (!g) return;
  openSheet(`<div class="center-col pad"><div class="spinner"></div></div>`);
  try {
    const url = await Cloud.inviteLink(gid);
    UI.shareUrl = url; UI.shareText = L(`Vào nhóm “${g.name}” trên Goldshell để chia tiền nhé:`, `Join “${g.name}” on Goldshell to split costs:`);
    setSheet(`<h2 class="sheet-title">${L('Link mời', 'Invite link')}</h2>
      <p class="muted">${L('Bạn bè mở link, đăng nhập bằng Google và chọn tên mình trong nhóm.', 'Friends open the link, sign in with Google and pick their name in the group.')}</p>
      <div class="link-box"><span>${esc(url)}</span><button class="btn btn-sm btn-dark" data-act="copyLink" data-url="${esc(url)}">${L('Sao chép', 'Copy')}</button></div>
      <button class="btn btn-gold btn-block mt12" data-act="shareUrl">${I.link} ${L('Gửi qua Zalo, Messenger…', 'Send via Zalo, Messenger…')}</button>
      <p class="tiny muted mt8">${L('Ai có link đều có thể vào nhóm. Chỉ gửi cho người trong nhóm.', 'Anyone with the link can join. Only send it to group members.')}</p>`);
  } catch (e) {
    const why = e.message === 'not_admin' ? L('Chỉ quản trị viên mới chia sẻ được link mời.', 'Only admins can share the invite link.')
      : e.message === 'not_synced' ? L('Nhóm chưa lưu lên máy chủ. Đợi vài giây rồi thử lại.', 'The group hasn\'t finished saving yet. Wait a few seconds and try again.')
      : L('Kiểm tra kết nối mạng rồi thử lại.', 'Check your connection and try again.');
    setSheet(`<h2 class="sheet-title">${L('Chưa tạo được link', 'Couldn\'t create the link')}</h2><p class="muted">${why}</p>`);
  }
}

/* ---------------- VietQR payments (signed-in) ---------------- */
const payeeKey = name => 'p:' + NLP.norm(name || '').trim();
function payeeFor(t) {
  if (t.kind === 'loan' || t.kind === 'extra') return findLoan(t.id)?.payAccount || null;
  if (t.kind === 'group') { const m = findGroup(t.gid)?.members.find(x => x.id === t.to); if (m?.bank) return m.bank; }
  return (S.payees || {})[payeeKey(t.name)] || null;
}
function payLiveHTML(t) {
  const b = payeeFor(t);
  const head = `<h2 class="sheet-title">${L('Trả bằng VietQR', 'Pay with VietQR')}</h2>
    <div class="pay-card"><span class="muted tiny">${L('Số tiền', 'Amount')}</span><div class="pay-amt">${vnd(t.amount)}</div>
      <div class="kv"><div><span>${L('Người nhận', 'To')}</span><b>${esc(t.name)}</b></div><div><span>${L('Nội dung', 'Reference')}</span><b>${esc(VietQR.cleanMemo(t.memo))}</b></div>${t.due ? `<div><span>${L('Hạn', 'Due')}</span><b>${fmtDate(t.due, true)}</b></div>` : ''}${t.fee ? `<div><span>${L('Gồm phí trả trước hạn', 'Incl. early repayment fee')}</span><b>${vnd(t.fee)}</b></div>` : ''}</div></div>`;
  if (!b || UI.flow.editPayee) {
    return head + `<div class="card-title mt12">${L(`Tài khoản nhận của ${esc(t.name)}`, `${esc(t.name)}'s receiving account`)}</div>
      ${bankFields(b || {})}
      <button class="btn btn-gold btn-block mt12" data-act="savePayee">${L('Tạo mã QR', 'Create QR code')}</button>
      <button class="btn btn-ghost btn-block mt8" data-act="payApply">${L('Tôi đã trả bằng cách khác', 'I paid another way')}</button>`;
  }
  const bk = bankByBin(b.bin);
  return head + `<div class="qr-wrap">${VietQR.svg({ bin: b.bin, account: b.account, amount: t.amount, memo: t.memo }, 190)}
      <span class="tiny muted">${esc(bk ? bk[1] : b.bin)} · ${esc(b.account)}${b.name ? ' · ' + esc(b.name) : ''}</span>
      <button class="link tiny" data-act="editPayee">${L('Sửa tài khoản', 'Change account')}</button></div>
    <p class="tiny muted">${L('Mở app ngân hàng → Quét mã QR. Số tiền và nội dung đã được điền sẵn. Bạn tự xác thực trong app ngân hàng.', 'Open your banking app → Scan QR. Amount and reference are filled in. You approve inside your banking app.')}</p>
    <div class="row-btns mt8"><button class="btn btn-ghost" data-act="copyLink" data-url="${esc(b.account)}">${L('Chép số TK', 'Copy account')}</button><button class="btn btn-ghost" data-act="copyLink" data-url="${esc(VietQR.cleanMemo(t.memo))}">${L('Chép nội dung', 'Copy reference')}</button></div>
    <button class="btn btn-gold btn-block mt12" data-act="payApply">${I.check} ${L('Tôi đã chuyển khoản', 'I\'ve made the transfer')}</button>
    <p class="tiny muted center mt8">${L('Goldshell không thấy được giao dịch ngân hàng. Chỉ bấm khi bạn đã chuyển thành công.', 'Goldshell can\'t see bank transactions. Only tap this once the transfer succeeded.')}</p>`;
}

/* ---------------- AI consent ---------------- */
function aiConsentSheet(next) {
  UI.aiNext = next;
  openSheet(`<h2 class="sheet-title">${L('Cho Shelly đọc ảnh?', 'Let Shelly read the image?')}</h2>
    <p class="muted">${L('Ảnh sẽ được gửi tới Google Gemini để đọc số tiền, ngày và tên bên cho vay. Google có thể dùng dữ liệu gửi qua gói miễn phí để cải thiện dịch vụ. Đừng gửi ảnh có số CCCD hay thông tin bạn không muốn chia sẻ.', 'The image is sent to Google Gemini to read amounts, dates and the lender name. Google may use data sent through its free tier to improve its services. Don\'t send images showing ID numbers or anything you don\'t want to share.')}</p>
    <p class="tiny muted">${L('Mọi con số tính toán vẫn do công cụ toán học của Goldshell thực hiện, và bạn luôn kiểm tra trước khi lưu.', 'All calculations are still done by Goldshell\'s maths engine, and you always review before saving.')}</p>
    <button class="btn btn-gold btn-block mt12" data-act="aiConsentYes">${L('Đồng ý, đọc ảnh', 'OK, read it')}</button>
    <button class="btn btn-ghost btn-block mt8" data-act="aiConsentNo">${L('Không, tôi sẽ tự nhập', 'No, I\'ll type it')}</button>`);
}

/* ---------------- notifications: push toggle ---------------- */
async function pushRowHTML() {
  const st = await Cloud.pushStatus();
  if (st === 'unsupported') return `<p class="tiny muted">${L('Thiết bị này chưa hỗ trợ thông báo đẩy. Trên iPhone, hãy thêm Goldshell vào Màn hình chính trước.', 'This device doesn\'t support push notifications. On iPhone, add Goldshell to your Home Screen first.')}</p>`;
  if (st === 'denied') return `<p class="tiny muted">${L('Bạn đã chặn thông báo cho trang này trong cài đặt trình duyệt.', 'Notifications are blocked for this site in your browser settings.')}</p>`;
  return `<label class="tgl-row"><span><b>${L('Thông báo đẩy trên máy này', 'Push notifications on this device')}</b><span class="tiny muted">${L('Nhắc hạn trả mỗi sáng', 'Due-date reminders each morning')}</span></span><input type="checkbox" class="tgl" data-push="1" ${st === 'on' ? 'checked' : ''}></label>`;
}

/* ---------------- actions ---------------- */
const ACCOUNT_ACTIONS = {
  googleLogin: () => Cloud.startGoogleLogin().catch(() => toast(L('Chưa mở được trang đăng nhập Google', 'Couldn\'t open Google sign-in'))),
  preLang: d => { try { localStorage.setItem('gs.lang', d.l); } catch (e) { } renderSignIn(); },
  startDemo: () => { try { localStorage.setItem('gs.mode', 'demo'); } catch (e) { } startDemoMode(); },
  leaveDemo: () => { try { localStorage.removeItem('gs.mode'); } catch (e) { } location.reload(); },
  signOut: () => confirmSheet(L('Đăng xuất?', 'Sign out?'), L('Dữ liệu vẫn được lưu trong tài khoản của bạn.', 'Your data stays saved in your account.'), () => Cloud.signOut(false)),
  signOutAll: () => confirmSheet(L('Đăng xuất khỏi mọi thiết bị?', 'Sign out everywhere?'), L('Mọi thiết bị đang đăng nhập sẽ phải đăng nhập lại.', 'Every signed-in device will need to sign in again.'), () => Cloud.signOut(true)),
  deleteAccount: () => confirmSheet(L('Xoá tài khoản vĩnh viễn?', 'Delete your account permanently?'), L('Mọi khoản nợ, khoản vay, lịch sử và cài đặt sẽ bị xoá. Trong các nhóm, tên bạn được thay bằng “Người dùng đã xoá” để số dư của người khác vẫn đúng. Không thể hoàn tác.', 'All debts, loans, history and settings are deleted. In groups your name is replaced with “Deleted user” so other members\' balances stay correct. This can\'t be undone.'),
    async () => { try { await Cloud.deleteAccount(); } catch (e) { toast(L('Chưa xoá được, thử lại sau', 'Couldn\'t delete, try again later')); } }, true),
  emailConfirm: async d => {
    const to = normEmail($('#cfEmail')?.value);
    if (!validEmail(to)) return toast(L('Email chưa đúng', 'That email doesn\'t look right'));
    const r = findInf(d.id); if (!r) return;
    try { await Cloud.emailConfirm(r.id, UI.shareUrl, to); if (r.email !== to) { r.email = to; save(); } toast(L(`Đã gửi email cho ${r.person} ✓`, `Emailed ${r.person} ✓`)); }
    catch (e) { toast(emailError(e)); }
  },
  bankSheet: () => bankSheet(),
  saveBank: async () => {
    const b = readBankFields(); if (!b) return;
    try { await Cloud.saveProfile({ bank_bin: b.bin, bank_account: b.account, bank_name: b.name }); closeSheet(); render(); toast(L('Đã lưu tài khoản nhận tiền', 'Receiving account saved')); } catch (e) { toast(L('Chưa lưu được, thử lại', 'Couldn\'t save, try again')); }
  },
  clearBank: async () => { try { await Cloud.saveProfile({ bank_bin: null, bank_account: null, bank_name: null }); closeSheet(); render(); } catch (e) { toast(L('Chưa lưu được, thử lại', 'Couldn\'t save, try again')); } },
  doImport: () => { const n = Cloud.importDemo(); closeSheet(); afterChange(); toast(L(`Đã nhập ${n} bản ghi`, `Imported ${n} records`)); },
  joinAs: async d => {
    const code = UI.join?.code; if (!code) return;
    try { const gid = await Cloud.joinGroup(code, d.id || null, S.user.name || null); UI.join = null; closeSheet(); push('group', { id: gid }); toast(L('Đã vào nhóm 🎉', 'You joined the group 🎉')); }
    catch (e) { toast(L('Chưa vào được nhóm. Có thể tên này đã có người chọn.', 'Couldn\'t join. Someone may have already picked that name.')); }
  },
  shareUrl: () => shareOrCopy(UI.shareUrl, UI.shareText),
  editPayee: () => { UI.flow.editPayee = true; renderPay(); },
  savePayee: () => {
    const b = readBankFields(); if (!b) return;
    const t = UI.flow.t;
    if (t.kind === 'loan' || t.kind === 'extra') findLoan(t.id).payAccount = b;
    else { S.payees = S.payees || {}; S.payees[payeeKey(t.name)] = b; }
    UI.flow.editPayee = false; save(); renderPay();
  },
  aiConsentYes: () => { S.prefs.aiDocs = true; save(); closeSheet(); const f = UI.aiNext; UI.aiNext = null; if (f) f(); },
  aiConsentNo: () => { closeSheet(); UI.aiNext = null; bot(P('Không sao! Bạn kể cho mình các thông tin chính là được: bên cho vay, số tiền, mỗi tháng trả bao nhiêu, ngày nào.', 'No problem! Just tell me the key details: lender, amount, monthly payment and the day it\'s due.')); }
};
