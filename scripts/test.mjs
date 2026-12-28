// 自動テスト：除外ルールと、作ったページ（dist/）が決まりを守っているかを確かめる。
// 使い方：node scripts/test.mjs （先に node scripts/build.mjs を実行しておく）

import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { judge } from './lib/filter.mjs';
import { readJson } from './lib/util.mjs';
import { loadWorks } from './lib/load-works.mjs';
import { AREAS, prefId } from './lib/region.mjs';
import { esc, oomeOK } from './lib/text.mjs';

let failed = 0;
const ok = (cond, msg) => {
  if (cond) console.log(`OK  ${msg}`);
  else {
    failed++;
    console.log(`NG  ${msg}`);
    // GitHub の実行ページの注釈にも出す（スマホやAPIから、どれがNGか見られるように）
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=テスト::${String(msg).replace(/[\r\n]+/g, ' ').slice(0, 300)}`);
  }
};

// 1. 除外ルール
const { works: chars, corners } = loadWorks();
const settings = readJson('config/settings.json');
// 買える商品がある作品（build.mjs と同じデータを読む。見本データのときはコーナーごとの見本も足す）
const buyableAll = [
  ...readJson(process.env.DATA_LATEST ?? 'data/latest.json', []),
  ...(process.env.DATA_LATEST ? readdirSync('test').filter((f) => /^fixture-corner-[a-z]+\.json$/.test(f)).flatMap((f) => readJson(`test/${f}`, [])) : []),
].filter((i) => i.avail !== 0);
const liveWorks = chars.filter((c) => buyableAll.some((i) => i.c === c.slug));
const noItemWorks = chars.filter((c) => !liveWorks.includes(c));
const chiikawa = chars.find((c) => c.slug === 'chiikawa');
const pokemon = chars.find((c) => c.slug === 'pokemon');
const base = { code: 'shop:1', url: 'https://hb.afl.rakuten.co.jp/hgc/x/', img: 'https://thumbnail.image.rakuten.co.jp/x.jpg', price: 1000 };
ok(judge({ ...base, name: 'ちいかわ ぬいぐるみ S' }, chiikawa, settings).keep, 'ちいかわのぬいぐるみは載せる');
ok(!judge({ ...base, name: 'ちいかわ風 くま ぬいぐるみ' }, chiikawa, settings).keep, '「ちいかわ風」は載せない');
ok(!judge({ ...base, name: 'くま ぬいぐるみ' }, chiikawa, settings).keep, 'キャラ名がない商品は載せない');
ok(!judge({ ...base, name: 'ちいかわ 互換 ケース' }, chiikawa, settings).keep, '「互換」は載せない');
ok(['18禁', 'R-18', 'R18', '成人向け', 'アダルトグッズ', 'ヌード'].every((w) => !judge({ ...base, name: `ちいかわ タペストリー ${w}` }, chiikawa, settings).keep), '大人向け（18禁・R18・成人向け）の商品は載せない');
ok(judge({ ...base, name: 'ちいかわ パジャマ アダルトサイズ M' }, chiikawa, settings).keep, '大人の服のサイズ（アダルトサイズ）は載せる');
// コーナーの形で外すもの（ゲームソフト・楽天ブックスの本やCD・くじの賞品）。グッズは残す
{
  const dq = chars.find((c) => c.slug === 'dragonquest');
  const bsd = chars.find((c) => c.slug === 'bungo-stray-dogs');
  if (dq && bsd) {
    const t = (c, name) => judge({ ...base, name }, c, settings).keep;
    ok(!t(dq, 'ドラゴンクエストIII そして伝説へ…- Switch') && !t(dq, 'アルティメット ヒッツ ドラゴンクエストV 天空の花嫁') && !t(dq, '星のカービィ ドラゴンクエスト スターアライズ スイッチ'), 'ゲームソフト（- Switch・廉価版・名前の最後がスイッチ）は載せない');
    ok(t(dq, 'ドラゴンクエスト スライム 収納ケース Nintendo Switch') && t(dq, 'ドラゴンクエスト スライム ぬいぐるみ'), 'Switch のケースやぬいぐるみは載せる');
    ok(!t(bsd, '文豪ストレイドッグス 49 [ 朝霧 カフカ ]') && !t(bsd, '文豪ストレイドッグス 小説 （角川文庫）') && !t(bsd, '文豪ストレイドッグス キャラクターソング CD'), '楽天ブックスの本・文庫・CD は載せない');
    ok(!t(bsd, 'バンプレスト 一番くじ 文豪ストレイドッグス A賞 フィギュア') && !t(bsd, '文豪ストレイドッグス B賞 タオル'), 'くじの賞品は載せない');
    ok(t(bsd, '文豪ストレイドッグス アクリルスタンド 太宰治') && t(bsd, '文豪ストレイドッグス CDケース 収納'), 'アクスタや CD ケースは載せる');
  }
}
// 2026-11-21（#121）本当のデータで見つけたまざりもの：前に【新品】などがついたソフト・3DS や Xbox のソフト・「〔著〕」の本・作品と関係ない同じ名前の物。グッズは残す
{
  const w = (s) => chars.find((c) => c.slug === s);
  const [dq, kirby, mc, im, ens, hq] = ['dragonquest', 'kirby', 'minecraft', 'idolmaster', 'enstars', 'haikyu'].map(w);
  if (dq && kirby && mc && im && ens && hq) {
    const t = (c, name) => judge({ ...base, name }, c, settings).keep;
    ok(!t(dq, '【新品】Nintendo Switch ドラゴンクエスト モンスターズ') && !t(dq, 'ドラゴンクエスト 1&2 Switch ゲームソフト') && !t(dq, '【3DS】ドラゴンクエスト') && !t(im, 'アイドルマスター - Xbox360'), 'ゲーム：前に【新品】がついたソフト・3DS・Xbox のソフトは載せない');
    ok(t(dq, '【新品】Nintendo Switch ドラゴンクエスト スライム 収納ケース') && t(dq, 'ドラゴンクエスト スライム ソフトビニール フィギュア'), 'ゲーム：前に【新品】がついた Switch のケース・ソフビは載せる');
    ok(!t(kirby, '星のカービィ ぼうけんのお話 （角川つばさ文庫） [ 作者 名前 ]') && !t(mc, 'マインクラフト ぼうけんの本 [ 作者 ]') && !t(ens, 'あんさんぶるスターズ！ 〔1〕 お話 作者/〔著〕'), 'ゲーム・アイドル：楽天ブックスの本（文庫・[ 作者 ]・〔著〕）は載せない');
    ok(t(mc, 'レゴ マインクラフト クリーパー [ おもちゃ 玩具 プレゼント ]') && t(kirby, '星のカービィ ぬいぐるみ ワドルディ'), 'ゲーム：[ おもちゃ ] と書いたレゴやぬいぐるみは載せる');
    const tr = w('touken-ranbu');
    ok(judge({ ...base, name: 'ポケモン Switch2 ゲームソフト ケース 24枚収納' }, pokemon, settings).keep && (!tr || (t(tr, '刀剣乱舞 アクリルスタンド アニメ/漫画 グッズ') && !t(tr, '刀剣乱舞 お話 1 作者/漫画'))), 'ゲームソフトのケース・「アニメ/漫画」と並べたグッズは載せる（マンガの本は載せない）');
    ok(!t(hq, 'マットレス ハイキューブ シングル') && t(hq, 'ハイキュー!! アクリルスタンド 日向翔陽'), 'ハイキュー：同じ字の「ハイキューブ」は載せない');
  }
}
ok(!judge({ ...base, name: 'ポケモンカードゲーム 拡張パック BOX' }, pokemon, settings).keep, 'ポケカは載せない');
ok(!judge({ ...base, name: 'ポケモン シングルカード ピカチュウ' }, pokemon, settings).keep, 'シングルカードは載せない');
ok(judge({ ...base, name: 'ポケモンセンター ピカチュウ ぬいぐるみ' }, pokemon, settings).keep, 'ピカチュウのぬいぐるみは載せる');
ok(!judge({ ...base, name: 'ちいかわ マグ', price: 0 }, chiikawa, settings).keep, '価格がない商品は載せない');
ok(!judge({ ...base, name: 'ちいかわ ハチワレ ぬいぐるみ【未使用品】' }, chiikawa, settings).keep && !judge({ ...base, name: 'ちいかわ マスコット 新品未開封' }, chiikawa, settings).keep, '未使用品・未開封品の出品は載せない');
ok(!judge({ ...base, name: '映画 ちいかわ 人魚の島のひみつ 入場者特典 第4弾 チャームミニフィギュア' }, chiikawa, settings).keep && !judge({ ...base, name: 'ちいかわ ボンボンドロップシール【非売品】' }, chiikawa, settings).keep, '映画の入場者特典・非売品は載せない');
ok(!judge({ ...base, name: 'アソートポケモンカードパック くじ オリパ' }, pokemon, settings).keep && judge({ ...base, name: 'ポケモン カードケース ピカチュウ' }, pokemon, settings).keep, 'ポケモンのオリパ・カードパックは載せない（カードケースは載せる）');
ok(!judge({ ...base, name: 'ちいかわ マグ', img: '' }, chiikawa, settings).keep, '画像がない商品は載せない');

// 推しキャラ：ページの場所が、ほかのページとかぶらない。名前の見分け
{
  const { CATEGORIES, oshiMatcher } = await import('./lib/classify.mjs');
  const seasons = readJson('config/seasons.json');
  const topicsCfg = readJson('config/topics.json');
  const reserved = new Set(['new', 'yoyaku', 'nesage', 'sainyuka', 'hatsubai', 'yosan', 'gotouchi', 'ranking', 'otona', 'kids', 'kaikata', ...topicsCfg.map((t) => t.slug), ...CATEGORIES.map((k) => k.slug), ...seasons.map((x) => x.slug)]);
  const rootPages = new Set(['search', 'koushiki', 'about', 'contact', 'privacy', 'terms', 'tanjoubi', 'gotouchi', 'calendar', 'yoyaku', ...chars.map((c) => c.slug)]);
  ok(seasons.every((x) => /^[a-z]+$/.test(x.slug) && !rootPages.has(x.slug) && /^\d\d-\d\d$/.test(x.from) && /^\d\d-\d\d$/.test(x.to) && x.words.length && x.label && (!x.event || /^\d\d-\d\d$/.test(x.event))), '季節の特集：場所・期間・言葉・イベントの日の設定がそろっている');
  for (const c of chars) {
    const slugs = (c.oshi ?? []).filter((o) => o.slug).map((o) => o.slug);
    ok(slugs.every((x) => /^[a-z0-9-]+$/.test(x) && !reserved.has(x)) && new Set(slugs).size === slugs.length, `推しキャラ：${c.name}のページの場所がかぶらない`);
    ok((c.oshi ?? []).every((o) => typeof o === 'object' && o.name), `推しキャラ：${c.name}の推しキャラに名前がある`);
  }
  const belle = oshiMatcher({ name: 'ベル', match: ['belle'], strict: true });
  ok(belle('スヌーピー ベル ぬいぐるみ') && belle('PEANUTS Belle マグ') && !belle('スヌーピー ラベル シール') && !belle('スヌーピー ベルト'), '推しキャラ：「ベル」と「ラベル」「ベルト」を分ける');
  const { activeSeasons, nextBirthday } = await import('./lib/season.mjs');
  const at = (d) => activeSeasons(seasons, d).map((x) => `${x.slug}${x.win.year}`).join(' ');
  ok(at('2026-10-21') === 'halloween2026 christmas2026 fukubukuro2027 techo2027' && at('2026-10-19') === 'halloween2026 christmas2026 techo2027' && at('2026-11-15') === 'christmas2026 fukubukuro2027 techo2027' && at('2027-01-05') === 'fukubukuro2027 oshougatsu2027 techo2027' && at('2027-07-01') === '', '季節の特集：期間と、名前に入れる年（福袋・手帳は11月なら来年）');
  const { seasonMatcher, seasonKeywords } = await import('./lib/season.mjs');
  const techo = activeSeasons(seasons, '2026-10-21').find((x) => x.slug === 'techo');
  const tm = seasonMatcher(techo);
  ok(tm('ちいかわ 手帳 2027 B6') && tm('スヌーピー 日めくりカレンダー 2027年') && !tm('ちいかわ 手帳 2026') && !tm('ちいかわ マグ 2027') && seasonKeywords(techo).join('・') === '手帳 2027・カレンダー 2027', '季節の特集：来年の手帳・カレンダーは「手帳」と「2027」の両方');
  ok(nextBirthday('10-31', '2026-10-21').days === 10 && nextBirthday('02-29', '2026-10-21').date === '2027-02-28' && nextBirthday('02-29', '2027-10-21').date === '2028-02-29' && nextBirthday('10-21', '2026-10-21').days === 0, '誕生日：次の誕生日（2月29日生まれは、うるう年でない年は2月28日）');
  const { regionOf, isGotouchi } = await import('./lib/region.mjs');
  ok(isGotouchi('【飛騨高山限定】ちいかわ ご当地 ぬいぐるみ') && isGotouchi('北海道限定　ちいかわ　メロン') && !isGotouchi('ちいかわ 当店限定 マグ') && !isGotouchi('ちいかわ ぬいぐるみ'), 'ご当地：「ご当地」か「地名＋限定」だけ');
  ok(
    !isGotouchi('ちいかわ ぬいぐるみ チャーム ご当地本舗 ガチャ') &&
      !isGotouchi('ちいかわ カプセルラバーマスコット ハチワレ 単品 ガチャ アニメ キャラ グッズ ストラップ カプセル 誕プレ レア フィギュア ご当地') &&
      isGotouchi('＼ポイント5倍／ 送料無料 【公式】 ちいかわ ご当地キーホルダー') &&
      isGotouchi('ちいかわ キーホルダー お土産 かわいい 雑貨 ギフト プレゼント 人気 おしゃれ 旅行 ご当地 熱海') &&
      isGotouchi('御当地ちいかわ ちりめん ポーチ'),
    'ご当地：お店の名前「ご当地本舗」と、商品名のうしろに並べただけの「ご当地」は数えない（地名があれば数える。御当地も）',
  );
  ok(regionOf('【飛騨高山限定】ちいかわ').pref === '岐阜' && regionOf('東京都限定 ちいかわ').pref === '東京' && regionOf('ちいかわ 京都限定').area.name === '近畿' && regionOf('ご当地キティ 草津温泉').pref === '群馬' && regionOf('ちいかわ マグ') === null, 'ご当地：地名から都道府県と地方（「東京都」は京都にしない）');
  ok(['富士急ハイランド', '富士吉田', '河口湖', '山中湖'].every((w) => regionOf(`ご当地スヌーピー ${w}`).pref === '山梨') && regionOf('ご当地スヌーピー 富士山').pref === '静岡' && regionOf('お台場限定 スヌーピー').pref === '東京' && regionOf('ご当地 道後 スヌーピー').pref === '愛媛', 'ご当地：名所の地名（富士急ハイランドは山梨・富士山は静岡のまま）');
  const { isAdult, isKids, isCollab } = await import('./lib/classify.mjs');
  {
    const no = ['26×38cm', 'H×W×D', 'W60×D40', '×10枚', '約20×55cm', 'ちいかわ ブランケット 70×100cm', 'ぬいぐるみ×2個', 'サンリオ 限定 ポーチ'].filter((x) => isCollab(x));
    const yes = ['〇〇コラボ', '作品名×サンリオキャラクターズ', 'ブランド名×作品名', 'ちいかわ ✕ ブランド名', 'ちいかわ×Disney'].filter((x) => !isCollab(x));
    ok(!no.length && !yes.length, `コラボの見分け：サイズ・セット数・「限定」は入れない${no.length || yes.length ? `（${[...no, ...yes].join('、')}）` : ''}`);
  }
  {
    const { collabNames } = await import('./lib/classify.mjs');
    const chiikawa = collabNames(chars.find((w) => w.slug === 'chiikawa'));
    const uma = ['ウマ娘', 'キタサンブラック'];
    const no = ['オフホワイト×ブラック', 'BL×RD', 'スーパーSALE×ポイントアップ', 'ジグソーパズル×アクスタ'].filter((x) => isCollab(x));
    if (isCollab('ちいかわ×うさぎ', chiikawa)) no.push('ちいかわ×うさぎ');
    const yes = ['〇〇コラボ', '作品名×サンリオキャラクターズ', 'ブランド名×作品名'].filter((x) => !isCollab(x) || !isCollab(x, chiikawa));
    if (!isCollab('ウマ娘 キタサンブラック×マイメロディ', uma)) yes.push('ウマ娘 キタサンブラック×マイメロディ');
    if (!isCollab('ちいかわ×うさぎ')) yes.push('ちいかわ×うさぎ（名前の一覧なし）');
    ok(!no.length && !yes.length, `コラボの見分け：色の組・セールの言葉・商品の組・同じ作品のキャラ同士は入れない${no.length || yes.length ? `（${[...no, ...yes].join('、')}）` : ''}`);
  }
  ok(isAdult('ちいかわ 長財布 レディース') && isAdult('ポケモン マグカップ') && !isAdult('ちいかわ キッズ 財布') && !isAdult('ポケモン ぬいぐるみ') && !isAdult('大人気 ちいかわ BIGぬいぐるみ') && !isAdult('ちいかわ インテリア ぬいぐるみ') && isAdult('大人用 ちいかわ ぬいぐるみ') && !isAdult('ちいかわ マグカップ付箋') && !isAdult('ちいかわ ぷにジェル 6歳 7歳 大人') && isKids('ちいかわ ぷにジェル 6歳 7歳 大人') && isKids('サンリオ 女の子 Tシャツ') && !isKids('スヌーピー メンズ Tシャツ'), '大人向け・子ども向けの見分け');
  ok(topicsCfg.every((t) => chars.some((c) => c.slug === t.work) && t.title && t.h1 && t.words.length && /^\d{4}-\d\d-\d\d$/.test(t.until ?? '2099-12-31')), '話題：作品・名前・言葉・期限の設定がそろっている');
  const mew = oshiMatcher({ name: 'ミュウ', match: ['mew'], strict: true });
  ok(mew('ポケモン ミュウ ぬいぐるみ') && !mew('ポケモン ミュウツー フィギュア') && !mew('Pokemon Mewtwo'), '推しキャラ：「ミュウ」と「ミュウツー」を分ける');
  const kitty = oshiMatcher({ name: 'ハローキティ', match: ['キティ', 'hello kitty'] });
  ok(kitty('ＨＥＬＬＯ ＫＩＴＴＹ ポーチ') && kitty('サンリオ キティちゃん マグ'), '推しキャラ：ほかの書き方でも見つける');
}

// 予約の締切・発売の時期と、楽天の情報の印（送料込み・ラッピング対応・販売期間）
{
  const { reservationInfo } = await import('./lib/classify.mjs');
  const { marksFor, altOf } = await import('./lib/view.mjs');
  const { parseItems } = await import('./lib/rakuten-core.mjs');
  const at = '2026-10-22T03:00:00.000Z';
  const r = (name, extra = {}) => reservationInfo({ name, ...extra }, at);
  ok(r('ちいかわ マスコット 予約', { end: '2026-11-10 23:59' }).deadline === '', '予約：販売期間の終わり（endTime）は締切にしない');
  ok(r('ちいかわ 予約 受付期間10/1〜10/31').deadline === '2026-10-31' && r('ちいかわ 予約 11/5まで').deadline === '2026-11-05', '予約：商品名に書いてある締切（受付期間は終わりの日）');
  ok(r('ポケモン カレンダー《11月予約》').label === '11月予約' && r('ちいかわ シーサー《05月予約》').release === '2027-05-15', '予約：「《11月予約》」の書き方（来年の月も）');
  ok(r('ポケモン カレンダー 11月7日発売予定 ご予約').label === '11月7日発売' && r('【予約 2027年2月中旬頃の発送予定】クロミ').label === '2027年2月中旬発送' && r('ちいかわ 予約 11/30発売').release === '2026-11-30', '予約：日にち・「頃の」・11/30 の書き方');
  ok(r('ポケモン カレンダー 10月17日発売 予約') === null, '予約：日にちまで書いてある発売日が過ぎたものは、予約にしない');
  const resv = r('ちいかわ マスコット 予約');
  const m1 = marksFor({ name: 'x', resv, end: '2026-11-10 23:59', postage: 0, gift: 1 }, at);
  ok(m1.extra === '販売期間 11/10 23:59まで' && m1.perks.join('・') === '送料込み・ラッピング対応', '印：予約の商品は「販売期間◯/◯まで」、送料込み・ラッピング対応');
  const m2 = marksFor({ name: 'x', end: '2026-10-25 23:59', postage: 1, gift: 0 }, at);
  ok(m2.extra === 'タイムセール 10/25 23:59まで' && m2.perks.length === 0 && marksFor({ name: 'x', postage: null, gift: null }, at).perks.length === 0, '印：予約でない商品はタイムセール、送料別・わからないときは印なし');
  const [p] = parseItems({ Items: [{ itemCode: 'a:1', itemName: 'ちいかわ', postageFlag: 0, giftFlag: 1 }] });
  const [q] = parseItems({ Items: [{ itemCode: 'a:2', itemName: 'ちいかわ' }] });
  ok(p.postage === 0 && p.gift === 1 && q.postage === null && q.gift === null, '印：楽天の postageFlag・giftFlag を読む（ないときは「わからない」）');
  ok(altOf('【送料無料】ちいかわ ポーチ') === 'ちいかわ ポーチ' && altOf('【ちいかわ ハチワレ キーホルダー】') === 'ちいかわ ハチワレ キーホルダー' && altOf('[ちいかわ][ハチワレ]') === 'ちいかわ ハチワレ' && altOf('') === '商品の画像', '画像の説明：飾りを外す。商品名が全部かっこの中でも空にしない');
}

// 2. 作ったページ
const files = [];
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
};
walk('dist');
const html = files.filter((f) => f.endsWith('.html'));

// 更新のお知らせ（/feed.xml。Atom 1.0）：XML として読めるか（タグの組・& の書き方）と、entry ごとの中身
const feedCheck = (xml) => {
  const body = xml.replace(/^<\?xml[^>]*\?>\s*/, '');
  const stack = [];
  let good = /^<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom"/.test(body) && !/&(?!(amp|lt|gt|quot|apos|#\d+);)/.test(body);
  for (const m of body.matchAll(/<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|</g)) {
    if (!m[2]) good = false;
    else if (m[4]) continue;
    else if (m[1]) good = good && stack.pop() === m[2];
    else stack.push(m[2]);
  }
  good = good && stack.length === 0;
  const entries = [...body.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
  const head = body.split('<entry>')[0];
  const has = (t, tag) => new RegExp(`<${tag}>[^<]+</${tag}>`).test(t);
  return {
    good,
    head: has(head, 'id') && has(head, 'title') && /<updated>\d{4}-\d\d-\d\dT00:00:00\+09:00<\/updated>/.test(head),
    entries,
    full: entries.every((e) => has(e, 'id') && has(e, 'title') && has(e, 'summary') && /<link rel="alternate" type="text\/html" href="https:\/\/[^"]+\/"\/>/.test(e) && /<updated>\d{4}-\d\d-\d\dT00:00:00\+09:00<\/updated>/.test(e)),
    paths: entries.map((e) => e.match(/<id>https?:\/\/[^/<]+(\/[^<]*)<\/id>/)?.[1] ?? ''),
    dates: entries.map((e) => e.match(/<updated>([^<]+)<\/updated>/)?.[1] ?? ''),
  };
};

// コーナー（config/corners/）：作品の置き場所・URL・見た目のファイル・関数の読みこみ
{
  const cornerFiles = readdirSync('config/corners').filter((f) => f.endsWith('.json'));
  const raw = cornerFiles.map((f) => [f, readJson(`config/corners/${f}`)]);
  ok(raw.every(([f, c]) => `${c.slug}.json` === f), 'コーナーのファイル名と slug がそろっている');
  const cornerSlugs = new Set(raw.map(([, c]) => c.slug));
  const declared = readJson('config/characters.json').map((c) => c.corner).filter(Boolean);
  ok(declared.every((x) => cornerSlugs.has(x)), `characters.json の corner はあるコーナーだけ（${[...new Set(declared)].join('・') || 'なし'}）`);
  const slugs = chars.map((c) => c.slug);
  const dup = slugs.filter((x, i) => slugs.indexOf(x) !== i);
  ok(dup.length === 0, `作品の slug が重なっていない${dup.length ? `（${dup.join('・')}）` : ''}`);
  const reserved = new Set(['search', 'koushiki', 'calendar', 'yoyaku', 'tanjoubi', 'gotouchi', 'about', 'contact', 'terms', 'privacy', 'techo', ...cornerSlugs, ...readJson('config/seasons.json', []).map((x) => x.slug)]);
  const clash = slugs.filter((x) => reserved.has(x));
  ok(clash.length === 0, `作品の slug がコーナー・全体のページと重ならない${clash.length ? `（${clash.join('・')}）` : ''}`);
  ok(chars.every((c) => /^[a-z0-9-]+$/.test(c.slug) && (c.oshi ?? []).every((o) => !o.slug || /^[a-z0-9-]+$/.test(o.slug))), '作品と推しキャラの slug は英小文字・数字・ハイフンだけ');
  ok(chars.every((c) => c.keywords?.length && c.match?.length && c.name), '作品に name・keywords・match がある');
  for (const fn of ['functions/search/[[path]].js', 'functions/koushiki/[[path]].js']) {
    const src = readFileSync(fn, 'utf8');
    ok(cornerFiles.every((f) => src.includes(`config/corners/${f}`)), `${fn}：コーナーのファイルを全部読みこんでいる`);
  }
  // 作ったページ：作品があって商品があるコーナーには、コーナーのトップと、コーナーの切りかえ
  const live = corners.filter((k) => k.slug !== 'chara' && chars.some((c) => c.corner === k.slug));
  for (const k of live) {
    const p = `dist/${k.slug}/index.html`;
    if (!existsSync(p)) continue;
    const s2 = readFileSync(p, 'utf8');
    ok(s2.includes('<nav class="corners" aria-label="コーナー">') && s2.includes(`href="/${k.slug}/" aria-current="page"`), `${p}：コーナーの切りかえがあり、いまのコーナーにペンの丸`);
  }
}
// 入荷メモ（作品のトップ）：件数を出さない・5行まで・記録の出どころを書く。見本データでは、ちいかわに入荷の増え方と売り切れまでの日数が出る
{
  const memos = chars
    .map((c) => [c.slug, existsSync(`dist/${c.slug}/index.html`) ? readFileSync(`dist/${c.slug}/index.html`, 'utf8').match(/<section class="memo[^"]*">([\s\S]*?)<\/section>/) : null])
    .filter(([, m]) => m);
  ok(memos.length > 0, `入荷メモがある（${memos.length}作品）`);
  ok(memos.every(([, m]) => !/\d+\s*件/.test(m[1].replace(/<[^>]+>/g, ''))), '入荷メモに件数を出していない');
  ok(memos.every(([, m]) => (m[1].match(/<li>/g) ?? []).length <= 5 && m[1].includes('class="asof"')), '入荷メモは5行まで・記録の出どころがある');
  ok(memos.every(([, m]) => !/短め|頃/.test(m[1].replace(/<[^>]+>/g, ''))), '入荷メモで「短め」と言い切らない・「頃」の発売日を使わない（#121）');
  if (process.env.DATA_LATEST) {
    const ch = memos.find(([s]) => s === 'chiikawa')?.[1][1] ?? '';
    ok(ch.includes('その前の3週間より多いペース') && ch.includes('見つけてから売り切れを見るまでが、まんなかで3日ほど'), '入荷メモ：記録がたまると、入荷の増え方と売り切れまでの日数が出る（見本）');
  }
}
// 発売のメモ（発売日カレンダーのいちばん下。#100）：件数を出さない・5行まで・出どころの1行・リンクはこのサイトの中だけ
{
  const hm = chars
    .map((c) => [c.slug, existsSync(`dist/${c.slug}/hatsubai/index.html`) ? readFileSync(`dist/${c.slug}/hatsubai/index.html`, 'utf8').match(/<section class="memo"><h2>発売のメモ<\/h2>([\s\S]*?)<\/section>/) : null])
    .filter(([, m]) => m);
  if (existsSync('dist/chiikawa/hatsubai/index.html')) ok(hm.some(([s]) => s === 'chiikawa'), '発売のメモ：見本データでは、ちいかわの発売日カレンダーに出る');
  ok(hm.every(([, m]) => !/\d+\s*件/.test(m[1].replace(/<[^>]+>/g, ''))), '発売のメモに件数（数字＋件）が出ていない');
  ok(hm.every(([, m]) => [...m[1].matchAll(/href="([^"]*)"/g)].every(([, h]) => h.startsWith('/') && !h.startsWith('//'))), '発売のメモのリンクがこのサイトの中だけ');
  ok(hm.every(([, m]) => { const n = (m[1].match(/<li>/g) ?? []).length; return n >= 2 && n <= 5 && m[1].includes('class="asof"'); }), '発売のメモは2〜5行・出どころの1行がある');
  ok(hm.every(([, m]) => !/もうすぐ|お早めに|締切|今だけ/.test(m[1])), '発売のメモにあおる言葉がない');
}
// コーナーの入荷メモ（/anime/・/game/・/idol/ の本文のいちばん下。#117）：件数・あおる言葉を出さない・2〜5行・出どころの1行・リンクはこのサイトの中だけ
// 見本データでは少なくとも1つのコーナーに出る（いま作った dist が本当のデータでも、見本データで別に作って確かめる）
{
  const memosIn = (dir) =>
    ['anime', 'game', 'idol']
      .filter((k) => existsSync(join(dir, k, 'index.html')))
      .map((k) => [k, readFileSync(join(dir, k, 'index.html'), 'utf8').match(/<section class="memo"><h2>入荷メモ<\/h2>([\s\S]*?)<\/section>/)])
      .filter(([, m]) => m);
  const out = mkdtempSync(join(tmpdir(), 'oshi-corner-memo-'));
  const fx = { DATA_LATEST: 'test/fixture-latest.json', DATA_META: 'test/fixture-meta.json', DATA_BOOKS: 'test/fixture-books.json', DATA_RANKING: 'test/fixture-ranking.json' };
  const r = spawnSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, ...fx, OUT_DIR: out }, encoding: 'utf8' });
  ok(r.status === 0, 'コーナーの入荷メモ：見本データでページを作れる');
  const fxMemos = memosIn(out);
  ok(fxMemos.length >= 1, `コーナーの入荷メモ：見本データでは、コーナーのトップの少なくとも1つに出る（${fxMemos.map(([k]) => k).join('・') || 'なし'}）`);
  ok(!/<section class="memo"><h2>入荷メモ<\/h2>/.test(existsSync(join(out, 'index.html')) ? readFileSync(join(out, 'index.html'), 'utf8') : ''), 'サイトのトップ（キャラのコーナー）には入荷メモを出さない（見本データ）');
  rmSync(out, { recursive: true, force: true });
  const cm = [...memosIn('dist'), ...fxMemos];
  ok(cm.every(([, m]) => !/\d+\s*件/.test(m[1].replace(/<[^>]+>/g, ''))), 'コーナーの入荷メモに件数（数字＋件）が出ていない');
  ok(cm.every(([, m]) => !/人気|注目|おすすめ/.test(m[1].replace(/<[^>]+>/g, ''))), 'コーナーの入荷メモに「人気」「注目」「おすすめ」が出ていない');
  ok(cm.every(([, m]) => [...m[1].matchAll(/href="([^"]*)"/g)].every(([, h]) => h.startsWith('/') && !h.startsWith('//'))), 'コーナーの入荷メモのリンクがこのサイトの中だけ');
  ok(cm.every(([, m]) => { const n = (m[1].match(/<li>/g) ?? []).length; return n >= 2 && n <= 5 && m[1].includes('class="asof"'); }), 'コーナーの入荷メモは2〜5行・出どころの1行がある');
  ok(!/<section class="memo"><h2>入荷メモ<\/h2>/.test(readFileSync('dist/index.html', 'utf8')), 'サイトのトップ（キャラのコーナー）には入荷メモを出さない');
}
// 読みもの（/yomimono/）：図の中に字を入れない（字は HTML）・計算の道具はどこにも送らない・絵に大きさの指定・調べた資料へのリンク
{
  const arts = readJson('config/yomimono.json', []);
  const KEEP_LOCAL_TOOLS = new Map([['gotouchi-snoopy', 'ot-gotouchi-snoopy'], ['gotouchi-kitty', 'ot-gotouchi-kitty']]);
  for (const a of arts) {
    const p = `dist/yomimono/${a.slug}/index.html`;
    ok(existsSync(p), `${p} がある`);
    if (!existsSync(p)) continue;
    const s2 = readFileSync(p, 'utf8');
    const svgs = [...s2.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => m[0]);
    ok(svgs.length >= 5 && svgs.every((x) => !/<text[\s>]/.test(x)), `${p}：図が5つ以上あり、図の中に字を入れていない（${svgs.length}こ）`);
    const tool = s2.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '').match(/<div class="fit"[\s\S]*?<\/script>/)?.[0] ?? '';
    // 例外：ご当地スヌーピーとご当地キティ（ot-gotouchi-kitty。ご当地キティ一覧の「持ってる」と同じ記録）の「集めた都道府県のチェック」は、集めた記録を残すための道具なので、その端末の localStorage（ot-gotouchi-snoopy）にだけ残す（#16 で決めた。わたしの推しと同じ「ブラウザの中だけの機能」。どこにも送らない）
    if (KEEP_LOCAL_TOOLS.has(a.slug)) ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(tool) && tool.includes(`KEY='${KEEP_LOCAL_TOOLS.get(a.slug)}'`) && (tool.match(/localStorage/g) ?? []).length === 1 && /try\{S=window\.localStorage;\}catch/.test(tool), `${p}：チェックの道具はどこにも送らず、この端末のブラウザの中だけに残す`);
    else ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage/.test(tool), `${p}：計算の道具はどこにも送らず、何も残さない`);
    ok(/<p class="yomi-hero"><img src="\/yomimono\/img\/[a-z0-9-]+\.webp" width="1200" height="600" alt="[^"]+"/.test(s2), `${p}：記事の絵に大きさと説明の指定がある`);
    if (a.sources) ok(s2.includes(`href="/yomimono/${a.slug}/shiryou/"`) && existsSync(`dist/yomimono/${a.slug}/shiryou/index.html`), `${p}：調べた資料のページがある`);
  }
}
// 読みもの一覧（/yomimono/）はテーマの h2（id つき）で分け、3つ以上なのでもくじが出る。記事は全部どこか1つに入り、記事のないテーマの見出しは出さない（#76）
{
  const arts = readJson('config/yomimono.json', []);
  const p = 'dist/yomimono/index.html';
  if (arts.length && existsSync(p)) {
    const s2 = readFileSync(p, 'utf8');
    const THEMES = { tsukuru: '作る・飾る・しまう', atsumeru: '買う・集める・送る', dekakeru: 'ライブ・お出かけ', gotouchi: 'ご当地', game: 'ゲーム', sonota: 'そのほか' };
    ok(arts.every((a) => !a.theme || (a.theme in THEMES && a.theme !== 'sonota')), '読みもの：theme は決めた5つのどれか');
    const heads = [...s2.matchAll(/<section class="yomi-th"><h2 id="([a-z]+)">([^<]+)<\/h2>/g)].map((m) => m[1]);
    const used = Object.keys(THEMES).filter((t) => arts.some((a) => (t === 'sonota' ? !a.theme : a.theme === t)));
    ok(heads.join() === used.join() && heads.every((t) => s2.includes(`<h2 id="${t}">${THEMES[t]}</h2>`)), `読みもの一覧：記事のあるテーマだけ、決めた順に見出しが出る（${heads.join('・')}）`);
    ok(heads.length < 3 || heads.every((t) => s2.includes(`<li><a href="#${t}">${THEMES[t]}</a></li>`)), '読みもの一覧：テーマが3つ以上のときはもくじが出る');
    const secs = Object.fromEntries([...s2.matchAll(/<section class="yomi-th"><h2 id="([a-z]+)">[\s\S]*?<\/section>/g)].map((m) => [m[1], m[0]]));
    ok(arts.every((a) => (s2.match(new RegExp(`href="/yomimono/${a.slug}/"`, 'g')) ?? []).length === 1 && secs[a.theme || 'sonota']?.includes(`href="/yomimono/${a.slug}/"`)), '読みもの一覧：記事が全部、そのテーマの中に1回ずつ入っている');
    ok(Object.entries(secs).every(([t, sec]) => {
      const got = [...sec.matchAll(/href="\/yomimono\/([a-z0-9-]+)\/"/g)].map((m) => arts.find((a) => a.slug === m[1])?.published ?? '');
      return got.every((d, i) => i === 0 || got[i - 1] >= d);
    }), '読みもの一覧：テーマの中は新しい順');
  }
}
// 読みもののコーナー（記事の corner）：そのコーナーのトップの下のほうに「◯◯の読みもの」の棚。読みものがないコーナーには出さない
// 棚の excludeRe：キャラの名前があってライセンス・公式・任天堂のどれもない商品名は外す（Switch 2 のケースの記事）
{
  const arts = readJson('config/yomimono.json', []);
  for (const k of corners.filter((x) => x.slug !== 'chara')) {
    const p = `dist/${k.slug}/index.html`;
    if (!existsSync(p)) continue;
    const s2 = readFileSync(p, 'utf8');
    const mine = arts.filter((a) => a.corner === k.slug);
    if (mine.length) ok(s2.includes(`<section class="yomi"><h2>${k.name}の読みもの</h2>`) && mine.every((a) => s2.includes(`href="/yomimono/${a.slug}/"`)), `${p}：${k.name}の読みものの棚がある`);
    else ok(!s2.includes('<section class="yomi">'), `${p}：読みものがないコーナーには読みものの棚を出さない`);
  }
  ok(arts.every((a) => !a.corner || corners.some((k) => k.slug === a.corner)), '読みものの corner はあるコーナーの名前');
  const sw = arts.find((a) => a.slug === 'switch2-case');
  if (sw) {
    const sh = sw.shelves.find((x) => x.id === 'hard');
    const rule = { match: sh.match, exclude: sh.exclude, excludeRe: sh.excludeRe ?? [] };
    const it = (name) => judge({ code: 'x', url: 'u', img: 'i', price: 1000, name }, rule, settings).keep;
    ok(it('Nintendo Switch 2 ハードケース ゲームカード収納'), 'Switch 2 のケースの棚：Switch 2 用のケースは載せる');
    ok(!it('Nintendo Switch 2 ハードケース カービィ'), 'Switch 2 のケースの棚：キャラの名前があってライセンスの表示がない物は外す');
    ok(it('任天堂ライセンス商品 Switch2 ハードケース カービィ'), 'Switch 2 のケースの棚：ライセンス商品のキャラ柄は載せる');
    ok(!it('Nintendo Switch 有機ELモデル ハードケース'), 'Switch 2 のケースの棚：前の Switch だけの物は外す');
  }
  // 棚のまざりもの（10/30）：クッションの棚にいす、足置きの棚にフットレスト付きのいす、祭壇のバルーンに赤ちゃん・子ども向けのセット
  const shelfOf = (slug, id) => arts.find((a) => a.slug === slug)?.shelves.find((x) => x.id === id);
  const keeps = (sh, name) => judge({ code: 'x', url: 'u', img: 'i', price: 1000, name }, { match: sh.match, exclude: sh.exclude, excludeRe: sh.excludeRe ?? [] }, settings).keep;
  const cu = shelfOf('kyuukei', 'cushion');
  if (cu) {
    ok(keeps(cu, '椅子 クッション 座布団 厚手 洗える'), '休けいのクッションの棚：いすのクッションは載せる');
    ok(!keeps(cu, 'ダイニングチェア 2脚セット クッション座面 背もたれ'), '休けいのクッションの棚：いすそのものは外す');
    ok(!keeps(cu, '折りたたみ椅子 クッション 座面高40cm'), '休けいのクッションの棚：折りたたみのいすは外す');
    ok(!keeps(cu, '敷布団 シングル クッション性'), '休けいのクッションの棚：布団は外す（座布団は載せる）');
  }
  const ft = shelfOf('kyuukei', 'foot');
  if (ft) {
    ok(keeps(ft, 'フットレスト デスク 足置き 高さ調整'), '休けいの足置きの棚：足置き台は載せる');
    ok(!keeps(ft, 'ゲーミングチェア フットレスト付 リクライニング'), '休けいの足置きの棚：フットレスト付きのいすは外す');
  }
  const bl = shelfOf('saidan', 'balloon');
  if (bl) {
    ok(keeps(bl, '数字バルーン 誕生日 飾り付け 90cm ゴールド'), '祭壇のバルーンの棚：数字のバルーンは載せる');
    ok(!keeps(bl, '誕生日 飾り付け バルーン ハーフバースデー 100日祝'), '祭壇のバルーンの棚：赤ちゃんのお祝いのセットは外す');
  }
}
// 買い方メモ（/<作品>/kaikata/。src/kaikata/<作品>.json）：楽天の商品と広告を出さない、作品のトップからつなぐ、終わった予定は出さない
{
  const dir = 'src/kaikata';
  const KK_IDS = new Set(['shinsaku', 'yoyaku', 'kuji', 'saihan', 'miwake']);
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  // build.mjs と同じく、記録を取った時刻（meta.fetchedAt）の日本の日付で見る（見本データでも build と同じ日になる）
  const metaPath = process.env.DATA_META ?? 'data/meta.json';
  const fetchedMs = existsSync(metaPath) ? Date.parse(JSON.parse(readFileSync(metaPath, 'utf8')).fetchedAt) : NaN;
  const today = new Date((Number.isFinite(fetchedMs) ? fetchedMs : Date.now()) + 9 * 3600000).toISOString().slice(0, 10);
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith('.json')) : []) {
    const slug = f.replace(/\.json$/, '');
    const k = readJson(`${dir}/${f}`);
    const shape =
      chars.some((c) => c.slug === slug) &&
      ymd.test(k.checked) &&
      k.shops?.length >= 2 &&
      k.shops.every((x) => x.kind && x.name && x.note && /^https:\/\//.test(x.url)) &&
      k.sections?.length >= 3 &&
      k.sections.every((x) => KK_IDS.has(x.id) && x.h && x.lines?.length) &&
      (k.events ?? []).every((e) => /^\d{4}-\d{2}(-\d{2})?$/.test(e.from) && ymd.test(e.until) && (!e.to || ymd.test(e.to)) && e.text) &&
      k.sources?.length >= 3 &&
      k.sources.every((x) => x.name && x.used && /^https:\/\//.test(x.url));
    ok(shape, `買い方メモ ${slug}：作品・確かめた日・お店・節・予定・資料がそろっている`);
    const p = `dist/${slug}/kaikata/index.html`;
    if (noItemWorks.some((c) => c.slug === slug)) continue;
    ok(existsSync(p), `${p} がある`);
    if (!existsSync(p)) continue;
    const s2 = readFileSync(p, 'utf8');
    ok(!s2.includes('hb.afl.rakuten.co.jp') && !s2.includes('<p class="ad">'), `${p}：楽天の商品と広告を出さない`);
    ok(k.shops.every((x) => s2.includes(`href="${x.url}" target="_blank" rel="noopener"`)), `${p}：公式のお店へのリンクがある`);
    ok(!/\[\[|\]\]/.test(s2), `${p}：中のページへのリンクの印が残っていない`);
    const past = (k.events ?? []).filter((e) => e.until < today);
    ok(past.every((e) => !s2.includes(e.text)), `${p}：終わった予定を出さない`);
    ok(readFileSync(`dist/${slug}/index.html`, 'utf8').includes(`<a href="/${slug}/kaikata/">買い方メモ</a>`), `${p}：作品のトップからつながる`);
  }
}
ok(files.length < 1000, `ファイル数が少ない（${files.length}件、上限2万件）`);
for (const need of ['dist/index.html', 'dist/about/index.html', 'dist/privacy/index.html', 'dist/404.html', 'dist/sitemap.xml', 'dist/robots.txt', ...liveWorks.flatMap((c) => [`dist/${c.slug}/index.html`, `dist/${c.slug}/new/index.html`])]) {
  ok(files.includes(need), `${need} がある`);
}
// 買える商品がない作品はページを作らない（楽天から取れなかった日など）。テストは止めず、注記で知らせるだけ
for (const c of noItemWorks) {
  console.log(`注意  ${c.name}：買える商品がないので、作品のページを作っていない`);
  if (process.env.GITHUB_ACTIONS) console.log(`::warning title=商品のない作品::${c.name}：買える商品がないので、作品のページを作っていない`);
  ok(!files.includes(`dist/${c.slug}/index.html`), `${c.name}：買える商品がない作品のページは作らない`);
}
// 作品名の新着が0件で、推しキャラの名前などで見つけた商品だけある作品（見本ではラブライブ！）：トップと新着のページを作る
{
  const newsZero = liveWorks.filter((c) => !buyableAll.some((i) => i.c === c.slug && !i.via));
  if (process.env.DATA_LATEST) ok(newsZero.some((c) => c.slug === 'lovelive') && noItemWorks.some((c) => c.slug === 'miku'), '見本：新着が0件の作品（ラブライブ！）と、買える商品がない作品（初音ミク）がある');
  if (process.env.DATA_LATEST) ok(existsSync('dist/lovelive/oshougatsu/index.html') && !existsSync('dist/miku/oshougatsu/index.html'), '見本：新着が0件の作品にも季節の特集の期間外のページ。商品がない作品には作らない');
  const sm = readFileSync('dist/sitemap.xml', 'utf8');
  // 更新のお知らせ（/feed.xml）
  {
    const xml = existsSync('dist/feed.xml') ? readFileSync('dist/feed.xml', 'utf8') : '';
    const f = feedCheck(xml);
    ok(xml && f.good && f.head && f.entries.length > 0 && f.full, '更新のお知らせ：/feed.xml が XML として読めて、feed の id・updated と、entry ごとの title・link・updated・summary がある');
    ok(f.entries.length <= 20, `更新のお知らせ：件数が20をこえない（${f.entries.length}件）`);
    ok(f.dates.every((d, i) => i === 0 || f.dates[i - 1] >= d) && xml.includes(`<updated>${f.dates[0]}</updated>\n<author>`), '更新のお知らせ：新しい順で、feed の updated はいちばん新しい entry の日');
    ok(f.paths.every((x) => /^\/yomimono\/[a-z0-9-]+\/$/.test(x) || /^\/bingo\/\d{4}-\d\d\/$/.test(x)) && f.paths.some((x) => x.startsWith('/yomimono/')), '更新のお知らせ：読みものと先月のまとめだけ（商品のページは入れない）');
    ok(f.paths.every((x) => sm.includes(`${x}</loc>`)) && !sm.includes('feed.xml'), '更新のお知らせ：noindex のページ（まとめの月など）を入れない・サイトマップに feed.xml は入れない');
    const names = buyableAll.map((i) => String(i.name ?? '').slice(0, 16)).filter((n) => n.length >= 8);
    ok(xml && !/rakuten|円|thumbnail|<img|\.jpg|\.webp|\.png/i.test(xml) && !names.some((n) => xml.includes(esc(n)) || xml.includes(n)), '更新のお知らせ：楽天のデータ（商品名・値段・楽天の URL・画像の URL）がない');
    const noLink = html.filter((x) => !readFileSync(x, 'utf8').includes(`<link rel="alternate" type="application/atom+xml" title="${esc(settings.siteName)}の更新" href="/feed.xml">`));
    ok(!noLink.length, `更新のお知らせ：全ページの head に /feed.xml の link がある${noLink.length ? `（${noLink.slice(0, 3).join('、')}）` : ''}`);
    const line = '<p class="more"><a href="/feed.xml">更新のお知らせ（RSS）</a></p>';
    ok(['dist/yomimono/index.html', 'dist/bingo/index.html'].every((x) => !existsSync(x) || readFileSync(x, 'utf8').includes(line)), '更新のお知らせ：/yomimono/ と /bingo/ のいちばん下に1行');
  }
  for (const c of newsZero) {
    const p = `dist/${c.slug}/new/index.html`;
    if (!existsSync(p)) continue;
    const s2 = readFileSync(p, 'utf8');
    ok(s2.includes('<p class="next">この7日に作品名で見つけた新着は、いまはありません。</p>') && !s2.includes('<ul class="grid"'), `${p}：新着が0件の日は1行だけで、ほかの商品で埋めない`);
    ok((process.env.SITE_MODE !== 'production' || s2.includes('<meta name="robots" content="noindex,follow">')) && !sm.includes(`/${c.slug}/new/</loc>`), `${p}：新着が0件の日は noindex,follow でサイトマップに入れない`);
    const top = readFileSync(`dist/${c.slug}/index.html`, 'utf8');
    ok(!top.includes('data-s="new"') && !top.includes(`href="/${c.slug}/new/"`), `dist/${c.slug}/index.html：新着が0件の日は新着の棚を出さない`);
    for (const f of html.filter((x) => x.startsWith(join('dist', c.slug) + '/') && /<p class="next">次は/.test(readFileSync(x, 'utf8')))) {
      const s3 = readFileSync(f, 'utf8');
      ok(!s3.includes(`の新着を並べています`) && s3.includes(`<a href="/${c.slug}/">${c.name}グッズのトップへ</a>`), `${f}：季節の特集の期間外のページ。新着が0件の日は「新着を並べています」と書かず、作品のトップへの1行`);
    }
  }
}
// 入荷ビンゴの記録（dist/bingo/data.json）だけは公開する。中身は月・推しキャラ・種類・見つけた日だけ
ok(!files.some((f) => f.endsWith('.json') && f !== join('dist', 'bingo', 'data.json')), 'データファイルを公開していない（入荷ビンゴの記録のほか）');
{
  const { KINDS: BK } = await import('./lib/bingo.mjs');
  const raw = existsSync('dist/bingo/data.json') ? readFileSync('dist/bingo/data.json', 'utf8') : '';
  const d = raw ? JSON.parse(raw) : {};
  const kinds = new Set(BK.map((x) => x.k));
  const shapeOk =
    d.v === 1 &&
    /^\d{4}-\d{2}$/.test(d.now) &&
    Object.keys(d).sort().join() === 'months,now,v' &&
    Object.entries(d.months ?? {}).every(
      ([m, cards]) =>
        /^\d{4}-\d{2}$/.test(m) &&
        Object.entries(cards).every(([k, card]) => /^[a-z0-9-]+\/[a-z0-9-]+$/.test(k) && Object.entries(card).every(([kind, day]) => kinds.has(kind) && /^\d{4}-\d{2}-\d{2}$/.test(day) && day.startsWith(m))),
    );
  ok(raw && shapeOk && !/https?:|円|\.jpg|\.png|\.webp/.test(raw), '入荷ビンゴ：公開する記録は月・推しキャラ・種類・見つけた日だけ（商品名・値段・URL・画像なし）');
}
// もっと見るのリンクに件数は出さない（「これだけしかない」と思われないように）
ok(!html.some((f) => /<p class="more"><a [^>]*>[^<]*（\d+件）/.test(readFileSync(f, 'utf8'))), 'もっと見るのリンクに件数を出していない');

// 検索結果での見え方（2026-10-26 サイト作りの原則）：説明文はページのデータから作る・値段は幅・同じ説明文を作らない・サイト名
{
  const metas = html.map((f) => [f, readFileSync(f, 'utf8').match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '']);
  const short = metas.filter(([f, d]) => !f.endsWith('404.html') && (d.length < 50 || d.length > 125));
  ok(short.length === 0, `説明文は50〜125字${short.length ? `（${short.slice(0, 3).map(([f, d]) => `${f} ${d.length}字`).join('、')}）` : ''}`);
  const dataShort = metas.filter(([f, d]) => /\/(new|yoyaku|nesage|sainyuka|yosan|ranking|otona|kids|hatsubai)\/index\.html$/.test(f) && d.length < 70);
  // 見本データは商品が少ないので、本当のデータのときだけ確かめる
  if (!process.env.DATA_LATEST) ok(dataShort.length === 0, `商品を並べるページの説明文は70字以上${dataShort.length ? `（${dataShort.slice(0, 3).map(([f]) => f).join('、')}）` : ''}`);
  const seen = new Map();
  for (const [f, d] of metas) seen.set(d, [...(seen.get(d) ?? []), f]);
  const dup = [...seen.values()].filter((v) => v.length > 1);
  ok(dup.length === 0, `同じ説明文のページがない${dup.length ? `（${dup[0].join('、')}）` : ''}`);
  const exact = metas.filter(([, d]) => /\d円(?!台|未満|以下|以上|まで)/.test(d));
  ok(exact.length === 0, `説明文の値段はピッタリではなく「◯円台」の幅${exact.length ? `（${exact[0][0]}）` : ''}`);
  const banned = metas.filter(([, d]) => /おすすめ|オススメ|お得|便利|簡単|安心|ぜひ|しましょう/.test(d));
  ok(banned.length === 0, `説明文に使わない言葉がない${banned.length ? `（${banned[0][0]}）` : ''}`);
  ok(html.every((f) => readFileSync(f, 'utf8').includes(`<meta property="og:site_name" content="${settings.siteName}">`)), '全ページに og:site_name（サイト名）');
  const top = readFileSync('dist/index.html', 'utf8');
  const ld = JSON.parse(top.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const site = [].concat(ld).find((x) => x['@type'] === 'WebSite');
  ok(site && site.name === settings.siteName && site.alternateName === settings.siteShortName && site.url === settings.siteUrl, 'トップに WebSite の構造化データ（name・alternateName・url）');
  ok(top.includes(`<title>${settings.siteName}｜`), 'トップの title はサイト名から始まる');
  ok(!files.some((f) => /\.(html|xml|txt)$/.test(f) && readFileSync(f, 'utf8').includes('oshi-techo.pages.dev')), '古い pages.dev のURLがページに残っていない');
  if (process.env.DATA_LATEST) {
    const d = (p) => metas.find(([f]) => f === join('dist', p))?.[1] ?? '';
    ok(/^楽天市場のちいかわグッズを1日2回集めています。\d+\/\d+までの7日で見つけた新着は\d+件、予約受付中は\d+件です。/.test(d('chiikawa/index.html')), `作品のページの説明文に新着と予約の数（${d('chiikawa/index.html')}）`);
  }
}
for (const icon of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) ok(files.includes(join('dist', icon)), `ファビコン ${icon} がある`);
// ファビコンの目印は、いまの絵の中身から作ったもの（絵を変えたら目印も変わる）
const iconV = (await import('node:crypto'))
  .createHash('sha1')
  .update(['favicon.svg', 'favicon.ico', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].map((f) => readFileSync(join('src/icons', f)).toString('base64')).join('|'))
  .digest('hex')
  .slice(0, 8);
ok(files.includes(join('dist', 'og.png')), 'SNSで共有したときの画像（og.png）がある');
{
  // ホーム画面に追加：名前とアイコン。ふだんのブラウザで開く（standalone だと iPhone でわたしの推しの保存が分かれる）
  const mf = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'));
  ok(mf.name === settings.siteName && mf.short_name === settings.siteShortName && mf.start_url === '/' && mf.display === 'browser' && mf.icons.every((i) => files.includes(join('dist', i.src.replace(/^\/|\?.*$/g, '')))), 'ホーム画面に追加：manifest の名前・開く場所・アイコンがあり、ふだんのブラウザで開く');
}
const ogV = (await import('node:crypto')).createHash('sha1').update(readFileSync('src/og.png')).digest('hex').slice(0, 8);
ok(!files.some((f) => f.startsWith(join('dist', 'og') + '/')) && !readdirSync('src/og').some((f) => f.endsWith('.ttf')), 'SNSの画像の元（src/og/）と字のファイルは公開しない・リポジトリに入れない');

const credit = readFileSync('src/credit.html', 'utf8');
const banners = readdirSync('src/banners').map((f) => readFileSync(join('src/banners', f), 'utf8'));
// ©®™ は権利の表記の記号（買い方メモ）なので、絵文字に数えない
const emoji = /(?![©®™])\p{Extended_Pictographic}/u;
// 楽天の決まりで使わない言葉と、サイト作りの原則（AIっぽさゼロ）で使わない言葉
const banned = ['定価', '最安値', '%オフ', '％オフ', '割引率', '転売', 'クリックして応援', '楽天公認', 'ぜひ', 'おすすめ', 'しましょう', '便利', '簡単', '安心', 'コツ', '使い方', '——', '›', '→'];

for (const f of html) {
  const s = readFileSync(f, 'utf8');
  // 商品名・ショップ名（楽天）と動画の題名・チャンネル名（YouTube）は変えられない。こちらが書いた文だけを見る
  const text = s
    .replace(/<template[\s\S]*?<\/template>/g, '')
    .replace(/<span class="(nm|sh|vt|vd)">[\s\S]*?<\/span>/g, '')
    .replace(/<[^>]+>/g, ' ');
  ok(/<title>[^<]+<\/title>/.test(s), `${f}：タイトルがある`);
  ok(s.includes(`<img src="/logo.svg" width="176" height="34" alt="${settings.siteName}">`) && s.includes('<nav class="fn" aria-label="しくみ">') && s.includes('<nav class="tabs" aria-label="作品">'), `${f}：ロゴの画像と、しくみ・作品に分けたメニューがある`);
  ok(s.includes(`<link rel="icon" href="/favicon.ico?v=${iconV}" sizes="48x48">`) && s.includes(`<link rel="icon" href="/favicon.svg?v=${iconV}" type="image/svg+xml">`) && s.includes(`<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=${iconV}">`) && !s.includes('url(/favicon.svg)'), `${f}：ファビコンの指定がある（絵の中身から作った目印つき）`);
  ok(s.includes('<link rel="manifest" href="/manifest.webmanifest">'), `${f}：ホーム画面に追加の manifest の指定がある`);
  // 読みものの記事は、その記事の絵（src/yomimono/img/<記事>-og.jpg。中身から作った目印つき）
  const ogArticle = s.match(/<meta property="og:image" content="[^"]*\/yomimono\/img\/([a-z0-9-]+-og\.jpg)\?v=([0-9a-f]{8})">/);
  const ogArticleOk = ogArticle && (await import('node:crypto')).createHash('sha256').update(readFileSync(join('src/yomimono/img', ogArticle[1]))).digest('hex').slice(0, 8) === ogArticle[2];
  // ページの顔の絵（/art/a2-<名前>-og-<hash8>.jpg）：ファイル名の目印が中身から作ったものと合う
  const ogArt = s.match(/<meta property="og:image" content="https:\/\/nyuka-techo\.com\/art\/(a2-[a-z0-9-]+-og-([0-9a-f]{8})\.jpg)">/);
  const ogArtOk = ogArt && existsSync(join('src/art', ogArt[1])) && (await import('node:crypto')).createHash('sha256').update(readFileSync(join('src/art', ogArt[1]))).digest('hex').slice(0, 8) === ogArt[2];
  ok((s.includes(`<meta property="og:image" content="${settings.siteUrl}og.png?v=${ogV}">`) || ogArticleOk || ogArtOk) && s.includes('<meta name="twitter:card" content="summary_large_image">'), `${f}：SNSで共有したときの画像の指定がある（画像の中身から作った目印つき）`);
  ok(!/<span class="ph"><img [^>]*alt=""/.test(s), `${f}：商品の画像に商品名がついている`);
  if (f === join('dist', 'koushiki', 'index.html') || /^dist\/(yomimono\/[a-z0-9-]+\/shiryou|[a-z0-9-]+\/kaikata)\/index\.html$/.test(f.split('\\').join('/'))) {
    // 読みものの「調べた資料」と買い方メモのページも、楽天以外へのリンクがあるので広告を出さない
    // YouTube のデータがあるページには、楽天の広告を出さない（YouTube API サービスの決まり III.G.1.d）
    ok(!s.includes('<p class="ad">') && !s.includes('<template class="bnt">') && !s.includes('hb.afl.rakuten.co.jp'), `${f}：楽天の広告（バナー・商品リンク・広告の表示）がない`);
  } else {
    ok(s.includes('<p class="ad"><b>広告</b>楽天アフィリエイトを利用しています</p>'), `${f}：「広告」の表示がある`);
    ok(s.includes(credit), `${f}：楽天のクレジットがそのまま入っている`);
    ok(banners.every((b) => s.includes(`<template class="bnt">${b}</template>`)), `${f}：バナー3つがそのまま入っている`);
  }
  ok(s.includes('<a href="/terms/">利用規約</a>'), `${f}：いちばん下に利用規約へのリンク`);
  ok(!emoji.test(text), `${f}：絵文字がない`);
  // 「ポイント」は要点の意味では使わない（楽天ポイントの「ポイント10倍」は事実なので出してよい）
  const hit = [...banned.filter((w) => text.includes(w)), ...(/ポイント(?!\d+倍)/.test(text) ? ['ポイント'] : [])];
  ok(hit.length === 0, `${f}：使わない言葉がない${hit.length ? `（${hit.join('、')}）` : ''}`);
  // 画面の説明は1行（スマホで全角22文字くらい）まで
  const lead = s.match(/<p class="lead">([^<]*)<\/p>/)?.[1] ?? '';
  ok([...lead].length <= 22, `${f}：説明が1行におさまる${lead ? `（${[...lead].length}文字）` : ''}`);
  for (const m of s.matchAll(/<a href="(https:\/\/hb\.afl\.rakuten\.co\.jp\/hgc\/[^"]+)"([^>]*)>/g)) {
    if (!m[2].includes('sponsored')) {
      ok(false, `${f}：商品リンクに sponsored がない`);
      break;
    }
  }
}

// 入荷ビンゴ（推しキャラのページのカード。scripts/lib/bingo.mjs・src/bingo.js・src/bingo.css）
{
  const { kindsOf, mergeBingo, cardLines, summarizeMonth, mergeSummary } = await import('./lib/bingo.mjs');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(
    eq(kindsOf('マグカップ'), ['mug']) && eq(kindsOf('ﾏｸﾞｶｯﾌﾟ'), ['mug']) && eq(kindsOf('冷蔵庫マグネット'), []) && eq(kindsOf('サングラス'), []) && eq(kindsOf('マグネット マグ'), ['mug']) &&
      eq(kindsOf('ぬいぐるみキーホルダー'), ['nui', 'key']) && eq(kindsOf('缶バッチ'), ['badge']) && eq(kindsOf('アクリルスタンド'), ['acsta']) && eq(kindsOf('巾着'), ['pouch']) &&
      eq(kindsOf('ハンカチ'), ['towel']) && eq(kindsOf('ステッカー'), ['sticker']) && eq(kindsOf('ボールペン'), []),
    '入荷ビンゴ：種類の言葉（マグネット・サングラスはマグにしない。1つの商品が2つの種類に当たってもよい）',
  );
  const hit = (n) => n.includes('ハチワレ');
  const oshis = [{ key: 'chiikawa/hachiware', c: 'chiikawa', hit }];
  const its = [
    { c: 'chiikawa', name: 'ハチワレ ぬいぐるみ', first: '2026-11-05T01:00:00.000Z', price: 1, url: 'https://x/' },
    { c: 'chiikawa', name: 'ハチワレ ぬいぐるみ S', first: '2026-10-31T15:30:00.000Z' },
    { c: 'chiikawa', name: 'ハチワレ タオル', first: '2026-11-20T01:00:00.000Z' },
    { c: 'chiikawa', name: 'うさぎ ポーチ', first: '2026-11-02T01:00:00.000Z' },
    { c: 'sanrio', name: 'ハチワレ シール', first: '2026-11-02T01:00:00.000Z' },
  ];
  const before = { v: 1, months: { '2025-10': { 'chiikawa/hachiware': { nui: '2025-10-01' } }, '2026-11': { 'chiikawa/hachiware': { towel: '2026-11-10', mug: '2026-11-04' } } } };
  const r = mergeBingo(before, its, oshis, '2026-11-21T00:00:00.000Z');
  ok(
    eq(r, { v: 1, months: { '2026-11': { 'chiikawa/hachiware': { nui: '2026-11-01', mug: '2026-11-04', towel: '2026-11-10' } } } }) && before.months['2026-11']['chiikawa/hachiware'].towel === '2026-11-10',
    '入荷ビンゴ：記録は日本時間の月ごと・いちばん早い日だけ残し、消さない。ほかの作品・推しは数えない。13か月より古い月は消す',
  );
  ok(eq(mergeBingo(null, its, oshis, '2026-11-21T00:00:00.000Z').months['2026-11']['chiikawa/hachiware'], { nui: '2026-11-01', towel: '2026-11-20' }), '入荷ビンゴ：記録がないときも、いま載っている商品から今月ぶんが埋まる');
  // 先月のまとめ（/bingo/<年>-<月>/）に使う数
  ok(eq(cardLines({ nui: '2026-10-03', acsta: '2026-10-02', badge: '2026-10-16', towel: '2026-10-09' }), { n: 2, first: '2026-10-09' }) && eq(cardLines({ nui: '2026-10-01' }), { n: 0, first: '' }), '入荷ビンゴ：そろった列の数と、いちばん早く列がそろった日（まん中はいつも埋まり）');
  ok(
    eq(summarizeMonth({ 'a/x': { nui: '2026-10-03', acsta: '2026-10-02', badge: '2026-10-16' }, 'a/y': { nui: '2026-10-05' }, 'a/z': {} }), { oshi: { 'a/x': { n: 3, l: 1, b: '2026-10-16' }, 'a/y': { n: 1, l: 0 } }, kinds: { nui: 2, acsta: 1, badge: 1 } }),
    '入荷ビンゴ：まとめは推しごとの印のマス・そろった列・ビンゴの日と、種類ごとの人数だけ',
  );
  {
    const sm = mergeSummary({ v: 1, months: { '2025-01': { oshi: { 'a/x': { n: 1, l: 0 } }, kinds: { nui: 1 } }, '2026-10': { oshi: {}, kinds: {} }, bad: 1 } }, { v: 1, months: { '2026-10': { 'a/y': { mug: '2026-10-09' } }, '2026-11': { 'a/x': { nui: '2026-11-01' } } } }, '2026-11-02T00:00:00.000Z');
    ok(eq(Object.keys(sm.months), ['2025-01', '2026-10']) && sm.months['2025-01'].oshi['a/x'].n === 1 && eq(sm.months['2026-10'].oshi, { 'a/y': { n: 1, l: 0 } }), '入荷ビンゴ：まとめの記録は、記録から消えた古い月を残し、終わった月を作り直し、今の月は入れない');
  }
  ok(/writeJson\('data\/bingo-summary\.json'/.test(readFileSync('scripts/bingo.mjs', 'utf8')), '入荷ビンゴ：更新で終わった月のまとめを data/bingo-summary.json に残す（非公開の記録といっしょに戻る）');
  const wf = readFileSync('.github/workflows/update.yml', 'utf8');
  ok(wf.indexOf('node scripts/fetch-yomimono.mjs') < wf.indexOf('node scripts/bingo.mjs') && wf.indexOf('node scripts/bingo.mjs') < wf.indexOf('node scripts/build.mjs') && /run: bash scripts\/quiet\.sh node scripts\/bingo\.mjs/.test(wf), '入荷ビンゴ：更新では「集める」のあと・「作る」の前に記録を足す（出力は非公開のメモだけ）');
  const bsrc = readFileSync('scripts/bingo.mjs', 'utf8');
  ok(/catch \(e\)/.test(bsrc) && /process\.exit\(0\);\s*$/.test(bsrc), '入荷ビンゴ：記録の更新は失敗しても公開を止めない');
  // ご当地の見つけた記録（scripts/lib/gotouchi-seen.mjs・scripts/gotouchi-seen.mjs。data/gotouchi-seen.json は非公開の記録）
  {
    const { mergeGotouchiSeen } = await import('./lib/gotouchi-seen.mjs');
    const subs = [{ key: 'sanrio/kitty', c: 'sanrio', hit: (n) => n.includes('キティ') }];
    const gi = [
      { c: 'snoopy', name: 'スヌーピー 北海道限定 キーホルダー', first: '2026-11-03T16:00:00.000Z', code: 's:1', price: 1, url: 'https://x/' },
      { c: 'snoopy', name: 'スヌーピー 横浜限定 マスコット', first: '2026-11-05T01:00:00.000Z' },
      { c: 'snoopy', name: 'スヌーピー ご当地 ストラップ', first: '2026-11-01T01:00:00.000Z' },
      { c: 'snoopy', name: 'スヌーピー 沖縄限定 タオル', first: '2026-11-01T01:00:00.000Z', avail: 0 },
      { c: 'snoopy', name: 'スヌーピー 京都 ぬいぐるみ', first: '2026-11-01T01:00:00.000Z' },
      { c: 'sanrio', name: 'ハローキティ 京都限定 根付', first: '2026-11-02T01:00:00.000Z' },
      { c: 'sanrio', name: 'マイメロディ 大阪限定 根付', first: '2026-11-02T01:00:00.000Z' },
    ];
    const gb = { v: 1, works: { snoopy: { hokkaido: { f: '2026-10-01', l: '2026-10-20' }, kanagawa: { f: '2026-11-10', l: '2026-11-10' }, nagasaki: { f: '2026-09-01', l: '2026-09-02', code: 's:9' } }, bad: { 'p-x': {} } }, extra: 1 };
    const gr = mergeGotouchiSeen(gb, gi, '2026-11-12', subs);
    ok(
      eq(gr, {
        v: 1,
        works: {
          sanrio: { kyoto: { f: '2026-11-02', l: '2026-11-12' }, osaka: { f: '2026-11-02', l: '2026-11-12' } },
          'sanrio/kitty': { kyoto: { f: '2026-11-02', l: '2026-11-12' } },
          snoopy: { hokkaido: { f: '2026-10-01', l: '2026-11-12' }, kanagawa: { f: '2026-11-05', l: '2026-11-12' }, nagasaki: { f: '2026-09-01', l: '2026-09-02' } },
        },
      }) && gb.works.snoopy.kanagawa.f === '2026-11-10',
      'ご当地の記録：f は早い日だけ・l は新しい日だけ書きかえ、いまない県も消さない。地名のないもの・ご当地でないもの・売り切れは数えない。キティは sanrio/kitty にも',
    );
    const keysOk = (r) => eq(Object.keys(r), ['v', 'works']) && Object.entries(r.works).every(([w, ps]) => /^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(w) && Object.entries(ps).every(([p, d]) => /^[a-z]+$/.test(p) && eq(Object.keys(d), ['f', 'l']) && /^\d{4}-\d{2}-\d{2}$/.test(d.f) && /^\d{4}-\d{2}-\d{2}$/.test(d.l)));
    ok(keysOk(gr) && eq(mergeGotouchiSeen(gr, gi, '2026-11-12', subs), gr), 'ご当地の記録：作品・県の id・日付のほかのキーを残さない。同じ日にもう一度足しても変わらない');
    // 見本データでスクリプトを2回動かす（DATA の場所を変えて）
    const tmp = mkdtempSync(join(tmpdir(), 'gseen-'));
    try {
      const out = join(tmp, 'gotouchi-seen.json');
      writeFileSync(out, readFileSync('test/fixture-gotouchi-seen.json'));
      const run = () => spawnSync(process.execPath, ['scripts/gotouchi-seen.mjs'], { env: { ...process.env, GITHUB_ACTIONS: '', DATA_LATEST: 'test/fixture-latest.json', DATA_META: 'test/fixture-meta.json', DATA_GOTOUCHI_SEEN: out }, encoding: 'utf8' });
      const r1 = run();
      const s1 = readJson(out, null);
      const r2 = run();
      const s2 = readJson(out, null);
      ok(
        r1.status === 0 && /^ご当地の記録：作品 \d+・県 \d+\n$/.test(r1.stdout) && r2.status === 0 && eq(s1, s2) && keysOk(s1) && eq(s1.works.snoopy.nagasaki, { f: '2026-08-10', l: '2026-09-20' }) && s1.works.snoopy.hokkaido.f === '2026-09-01' && s1.works.snoopy.hokkaido.l === '2026-10-18' && !!s1.works['sanrio/kitty'],
        'ご当地の記録：見本データで記録ができ、もう一度動かしても変わらない。見本の商品にない県（長崎）も残る。出力は数の1行だけ',
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    const gsrc = readFileSync('scripts/gotouchi-seen.mjs', 'utf8');
    const glib = readFileSync('scripts/lib/gotouchi-seen.mjs', 'utf8');
    ok(/catch \(e\)/.test(gsrc) && /process\.exit\(0\);\s*$/.test(gsrc) && !/from 'node:|process\.|readFile|writeFile/.test(glib), 'ご当地の記録：失敗しても公開を止めない。足し算の部品は node: の部品・process・ファイルを使わない');
    ok(wf.indexOf('node scripts/bingo.mjs') < wf.indexOf('node scripts/gotouchi-seen.mjs') && wf.indexOf('node scripts/gotouchi-seen.mjs') < wf.indexOf('node scripts/build.mjs') && /- name: ご当地の記録を足す\n\s+run: bash scripts\/quiet\.sh node scripts\/gotouchi-seen\.mjs/.test(wf), 'ご当地の記録：更新では入荷ビンゴの記録のあと・「作る」の前に足す（出力は非公開のメモだけ）');
    ok(!files.some((f) => /gotouchi-seen/.test(f)), 'ご当地の記録：dist に記録のファイルを入れない');
  }
  const js = readFileSync('src/bingo.js', 'utf8');
  ok(!/fetch\(|XMLHttpRequest|sendBeacon|document\.cookie|sessionStorage/.test(js) && (js.match(/'oshi-bingo'/g) ?? []).length >= 2 && /try \{\s*S = window\.localStorage/.test(js), '入荷ビンゴ：端末の localStorage（oshi-bingo）にだけ残し、どこにも送らない');
  // ③ 画像で保存：canvas で描く。共有（ファイル）かダウンロードだけで、どこにも送らない。Canva の絵・商品の画像は描かない
  ok(/toDataURL\('image\/png'\)/.test(js) && js.includes('navigator.share') && js.includes('l.download = name') && js.includes("'oshi-bingo-' + ") && js.includes("'推しグッズ入荷手帳'") && js.includes("'nyuka-techo.com'") && js.includes("textContent = '画像で保存'") && !/drawImage|new Image|\.webp|https?:\/\/(?!www\.w3\.org\/)/.test(js), '入荷ビンゴ：画像で保存は canvas で描き（絵・商品の画像なし）、共有かダウンロードだけ');
  const bcss = readFileSync('src/bingo.css', 'utf8');
  ok(!/radial-gradient|linear-gradient|border-radius:\s*999px|rotate\(|→/.test(bcss) && /prefers-reduced-motion/.test(bcss), '入荷ビンゴ：ドットは SVG の模様（グラデーションなし）・はんこは傾けない・動きを減らす設定では動かさない');
  // 額はマスの台紙の上（まん中と外側がすき通しの WebP。押すのは下のマス、はんこは額の上）
  const frames = readdirSync('src/art/bingo').filter((f) => /^frame-.+\.webp$/.test(f));
  const clear = (f) => { const b = readFileSync(join('src/art/bingo', f)); return b.toString('latin1', 12, 16) === 'VP8X' && (b[20] & 0x10) !== 0; };
  ok(frames.length >= 13 && frames.every(clear) && /\.bg-frame\{[^}]*z-index:1[^}]*pointer-events:none/.test(bcss) && /\.bg-bingo\{[^}]*z-index:2/.test(bcss), '入荷ビンゴ：額はすき通しでマスの台紙の上に重ね、マスは押せる（はんこは額の上）');
  if (process.env.DATA_LATEST) {
    const hw = readFileSync('dist/chiikawa/hachiware/index.html', 'utf8');
    const sec = hw.match(/<section class="bingo"[\s\S]*?<\/section>/)?.[0] ?? '';
    ok(/<div class="spread"><div class="flow"><ul class="grid" data-pool>[\s\S]*?のグッズの新着へ<\/a><\/p>(?:<nav class="tsugi2"[\s\S]*?<\/nav>)?<\/div><div class="side" data-stick><section class="bingo" id="bingo" data-k="chiikawa\/hachiware" data-m="2026-10"><h2>ハチワレの10月の入荷ビンゴ<\/h2><div class="bg-wrap">/.test(hw), '入荷ビンゴ：推しキャラのページのいちばん下（スマホ）・右の柱（パソコン）に、見出し（説明の行を重ねない）');
    ok((sec.match(/<li class="bg-c /g) ?? []).length === 9 && sec.indexOf('data-k="nui"') < sec.indexOf('st-mid') && sec.indexOf('st-mid') < sec.indexOf('data-k="pouch"') && /data-k="sticker"[^]*<\/ol>/.test(sec), '入荷ビンゴ：3×3 でまん中は「来た」');
    ok(sec.includes('<li class="bg-c st-on" data-k="nui"><span class="bg-a"><span class="bg-pic"><img src="/art/bingo-nui-') && sec.includes('<small class="bg-dt">10/3</small><small class="bg-nm">ぬいぐるみ</small>') && sec.includes('<li class="bg-c st-none" data-k="mug">') && sec.includes('<b class="bg-han">来た</b>'), '入荷ビンゴ：印のあるマスは日付と名前、ないマスは名前だけ（記録と、いま載っている商品から）');
    ok(sec.includes('<p class="bg-log"><span>10/2 アクスタ</span><span>10/3 ぬいぐるみ</span><span>10/9 タオル</span><span>10/12 キーホルダー</span>') && !/件/.test(sec), '入荷ビンゴ：見つけた日の記録は日付の順（件数は出さない）');
    const imgs = [...sec.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
    ok(imgs.length === 9 && imgs.every((t) => /src="\/art\/bingo-[a-z0-9-]+-[0-9a-f]{8}\.webp"/.test(t) && /width="\d+" height="\d+"/.test(t) && t.includes('loading="lazy"')) && imgs.every((t) => files.includes(join('dist', t.match(/src="\/([^"]+)"/)[1]))), '入荷ビンゴ：絵は中身の目印つきの名前・大きさ・lazy');
    const frameOf = (name) => (existsSync(`src/art/bingo/${name}.webp`) ? name : 'frame-11');
    ok(sec.includes(`src="/art/bingo-${frameOf('frame-10')}-`), '入荷ビンゴ：額は今月（10月）の絵（なければ11月の額）');
    ok(sec.includes('<p class="more"><a href="/bingo/">前の月とわたしの推しのカード</a></p></section>'), '入荷ビンゴ：推しキャラのページのカードの下に /bingo/ への1行');
    // /bingo/（推しの入荷ビンゴ（今月））
    const bp = readFileSync('dist/bingo/index.html', 'utf8');
    const bsecs = [...bp.matchAll(/<section class="bingo"[^>]*>/g)].map((x) => x[0]);
    ok(bp.includes('<title>推しの入荷ビンゴ（今月）｜') && bp.includes('<h1 class="tape">推しの入荷ビンゴ（今月）</h1>') && readFileSync('dist/sitemap.xml', 'utf8').includes('/bingo/</loc>') && readFileSync('dist/about/index.html', 'utf8').includes('<a href="/bingo/">推しの入荷ビンゴ</a>'), '入荷ビンゴ：/bingo/ の名前・サイトマップ・ページの下の目次');
    ok(bsecs.length >= 1 && bsecs.length <= 3 && bsecs.every((t) => t.includes(' data-plain')) && bp.includes('<div class="bg-list" id="bgmy" hidden></div>') && bp.includes('<p class="bg-hint">推しキャラのページで「わたしの推し」を選ぶと、ここに並びます</p>') && !/件/.test(bp.match(/<main[\s\S]*<\/main>/)[0]), '入荷ビンゴ：わたしの推しがいないときは、印が多い推しのカード3枚まで（袋なし）と1行。件数は出さない');
    const bcounts = bsecs.map((t) => Object.keys(JSON.parse(readFileSync('dist/bingo/data.json', 'utf8')).months['2026-10'][t.match(/data-k="([^"]+)"/)[1]] ?? {}).length);
    ok(bcounts.every((n, i) => n > 0 && (i === 0 || bcounts[i - 1] >= n)), '入荷ビンゴ：/bingo/ のカードは今月の印が多い順');
    const cfg = JSON.parse(bp.match(/<script type="application\/json" id="bgcfg">([^<]*)<\/script>/)[1]);
    ok(cfg.now === '2026-10' && Object.keys(cfg.frames).length === 13 && Object.values(cfg.frames).every((u) => files.includes(join('dist', u.slice(1)))) && cfg.kinds.length === 9 && cfg.kinds[4] === null && cfg.oshi['chiikawa/hachiware'][0] === 'ハチワレ' && !/https?:|円/.test(JSON.stringify(cfg).replace(cfg.ring, '')), '入荷ビンゴ：/bingo/ がカードを作る材料（12か月と誕生日の額・種類・推しの名前だけ）');
    const bgYk = Object.entries(cfg.oshi).filter(([, v]) => v[2] === 1).map(([k]) => k);
    ok(
      Object.values(cfg.oshi).every((v) => v.length === 3 && (v[2] === 0 || v[2] === 1)) &&
        bgYk.length > 0 &&
        Object.entries(cfg.oshi).every(([k, v]) => {
          const f = join('dist', k, 'index.html');
          return existsSync(f) && readFileSync(f, 'utf8').includes(' id="yoyaku"') === (v[2] === 1);
        }) &&
        bsecs.every((t) => {
          const k = t.match(/data-k="([^"]+)"/)[1];
          const at = bp.indexOf(t);
          const body = bp.slice(at, bp.indexOf('</section>', at));
          return body.includes(`<a href="/${k}/#yoyaku">${cfg.oshi[k][0]}の予約受付中</a>`) === (cfg.oshi[k][2] === 1);
        }) &&
        bsecs.some((t) => cfg.oshi[t.match(/data-k="([^"]+)"/)[1]][2] === 1) &&
        readFileSync('src/bingo-page.js', 'utf8').includes("'/#yoyaku'"),
      '入荷ビンゴ：/bingo/ の bgcfg の3つめ（0/1）は、その推しキャラのページに予約受付中の棚（id="yoyaku"）があるときだけ 1・見本のカードも同じ推しだけ #yoyaku への1行',
    );
    for (let mo = 1; mo <= 12; mo++) if (mo !== 11) ok(existsSync(`src/art/bingo/frame-${mo}.webp`), `入荷ビンゴ：${mo}月の額の絵がある`);
    ok(existsSync('src/art/bingo/frame-birthday.webp'), '入荷ビンゴ：誕生日の額の絵がある');
    const pjs = readFileSync('src/bingo-page.js', 'utf8');
    ok(!/XMLHttpRequest|sendBeacon|document\.cookie|sessionStorage|setItem/.test(pjs) && (pjs.match(/fetch\(/g) ?? []).length === 1 && pjs.includes("fetch('/bingo/data.json')") && pjs.includes("getItem('ot-my')") && bp.includes('window.otBingo'), '入荷ビンゴ：/bingo/ はわたしの推し（ot-my）を読むだけで、同じサイトの記録のほかは読まず、どこにも送らない');
    ok(!/<a class="bg-a"/.test(sec), '入荷ビンゴ：しおりがないページでは、シールをリンクにしない');
    ok(hw.includes("'oshi-bingo-t'") && hw.includes('.bg-card{') && !readFileSync('dist/chiikawa/index.html', 'utf8').includes('.bg-card{') && !readFileSync('dist/chiikawa/index.html', 'utf8').includes('oshi-bingo-t'), '入荷ビンゴ：CSS と動きは推しキャラのページだけに入れる');
    // トップの「わたしの推し」の袋の1行（#138）：飛び先の id="bingo" は推しキャラのページのカードだけ。my.js は oshi-bingo を読むだけ
    const myjs = readFileSync('src/my.js', 'utf8');
    ok((hw.match(/ id="bingo"/g) ?? []).length === 1 && bsecs.length > 0 && bsecs.every((t) => !t.includes(' id=')) && !readFileSync('src/bingo-page.js', 'utf8').includes("id = 'bingo'"), '入荷ビンゴ：id="bingo" は推しキャラのページのカードだけ（/bingo/ のカードには付けない）');
    ok(myjs.includes("S.getItem('oshi-bingo')") && !/setItem\('oshi-bingo'|removeItem\('oshi-bingo'/.test(myjs) && myjs.includes("'#bingo'") && myjs.includes("'に、まだあけていない袋があります'") && myjs.includes("className = 'myh'"), 'わたしの推し：まだあけていない入荷ビンゴの袋の1行（oshi-bingo は読むだけ・#bingo へ・予約受付中と同じ .myh）');
  }
  ok(readFileSync('dist/privacy/index.html', 'utf8').includes('入荷ビンゴ'), '入荷ビンゴ：プライバシーポリシーに、端末に残すものを1行');
}

// 楽天の商品を出すページには、楽天以外へのリンクを置かない（楽天の規約 第8条4項）
for (const f of html) {
  const s = readFileSync(f, 'utf8');
  if (!s.includes('https://hb.afl.rakuten.co.jp/hgc/')) continue;
  const other = [...s.replace(/<template[\s\S]*?<\/template>/g, '').matchAll(/<a [^>]*href="(https?:\/\/[^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => !/^https:\/\/(hb\.afl\.rakuten\.co\.jp|developers\.rakuten\.com|nyuka-techo\.com)\//.test(u));
  ok(other.length === 0, `${f}：商品のページに楽天以外へのリンクがない${other.length ? `（${other.slice(0, 2).join('、')}）` : ''}`);
}
if (process.env.DATA_RANKING) {
  const top = readFileSync('dist/index.html', 'utf8');
  const chi = readFileSync('dist/chiikawa/index.html', 'utf8');
  ok(top.includes('<h2>楽天のランキングに入っているグッズ</h2>') && top.includes('<span class="rk">20代女性ランキング入り</span>'), 'ランキング：トップにランキングに入っているグッズ');
  ok(chi.includes('<span class="rk">楽天ランキング入り</span>'), 'ランキング：新着のカードにも印');
  ok(chi.includes('<span class="rv">レビュー128件</span>') && !chi.includes('・平均'), 'レビューは件数だけ（平均は出さない）');
  ok(chi.includes('data-until="2026-10-19T16:59:00.000Z">ポイント10倍 10/20 01:59まで</span>'), 'ポイント倍率と終わる日時（過ぎたら消す）');
  ok(chi.includes('<h2>レビューが多いもの</h2>'), 'レビューが多いもの');
  ok(readFileSync('dist/pokemon/index.html', 'utf8').includes('<span class="nx">前に売り切れたことあり</span>'), '前に売り切れたことあり');
}
if (process.env.DATA_LATEST) {
  const oshi = readFileSync('dist/chiikawa/hachiware/index.html', 'utf8');
  const chi = readFileSync('dist/chiikawa/index.html', 'utf8');
  ok(oshi.includes('<title>ハチワレグッズの通販まとめ（人気') && oshi.includes('<h1 class="tape">ハチワレのグッズ</h1>'), '推しキャラ：ハチワレのページができる');
  ok((oshi.match(/item\.rakuten\.co\.jp%2Fshopo%2F/g) ?? []).length === 3, '推しキャラ：推しキャラの名前で探したグッズも並ぶ');
  ok(!readFileSync('dist/chiikawa/new/index.html', 'utf8').includes('shopo%2F'), '推しキャラ：推しキャラの名前で探したものは、作品の新着には出さない');
  ok(chi.includes('<a href="/chiikawa/hachiware/">ハチワレ</a>') && oshi.includes('<span aria-current="page">ハチワレ</span>'), '推しキャラ：ボタンから推しキャラのページへ行ける');
  ok(chi.includes('<a href="/search/?c=chiikawa&amp;q=%E3%83%A9%E3%83%83%E3%82%B3">ラッコ</a>'), '推しキャラ：ページがないキャラは「探す」へ');
  const topPage = readFileSync('dist/index.html', 'utf8');
  ok(topPage.includes('<section class="oshi" id="oshi"><h2>推しキャラ</h2><details><summary>ちいかわ</summary>') && topPage.includes('<a href="/chiikawa/hachiware/">ハチワレ</a>'), '推しキャラ：トップには作品ごとにたたんだボタン');
  ok(topPage.includes('<main class="sheet wrap top shelf">') && topPage.includes('<nav class="cats idx" aria-label="特集"><ul><li><a href="/christmas/">クリスマス</a></li>') && topPage.includes('<li><a href="#oshi">推しキャラから探す</a></li>'), 'トップ：横にすべらせる棚と、特集の目次');
  ok(!readFileSync('dist/sitemap.xml', 'utf8').includes('/chiikawa/hachiware/</loc>') && readFileSync('dist/sitemap.xml', 'utf8').includes('/chiikawa/</loc>'), '商品が少ないページ（見本のハチワレは7件）はサイトマップに入れない。作品のページは入れる');
  ok(oshi.includes('alt="ちいかわ ハチワレ ポーチ"') && chi.includes('alt="ちいかわ ぬいぐるみ S ハチワレ もちもち マスコット かわいい プレゼント"'), '商品の画像に商品名（【送料無料】などの飾りは外す）');
}
if (process.env.DATA_LATEST) {
  // 季節の特集（見本の日付 10/18 はハロウィンとクリスマスの期間）
  const xmas = readFileSync('dist/chiikawa/christmas/index.html', 'utf8');
  ok(xmas.includes('<title>ちいかわのクリスマスグッズ2026｜') && xmas.includes('<body class="dk s-christmas">') && xmas.includes('<h1 class="tape">ちいかわのクリスマスグッズ</h1><span class="stk stk-2" aria-hidden="true"></span>'), '季節の特集：作品ごとのページがデコつきでできる');
  ok((xmas.match(/item\.rakuten\.co\.jp%2Fxmas%2F/g) ?? []).length === 6, '季節の特集：季節の言葉が入ったグッズが並ぶ');
  ok(xmas.includes('.s-christmas{--da:') && xmas.includes('data:image/svg+xml'), '季節の特集：季節の色とシールのCSSが入る');
  ok(files.includes(join('dist', 'christmas', 'index.html')) && readFileSync('dist/christmas/index.html', 'utf8').includes('<a href="/chiikawa/christmas/">ちいかわのクリスマスグッズをもっと見る</a>'), '季節の特集：まとめのページから作品ごとのページへ');
  const topHtml = readFileSync('dist/index.html', 'utf8');
  ok(topHtml.includes('<section class="dks s-christmas"><div class="hw"><h2>クリスマスグッズ</h2>') && readFileSync('dist/chiikawa/index.html', 'utf8').includes('<section class="dks s-christmas">'), '季節の特集：トップと作品のページに入口');
  ok(topHtml.includes('<p class="fl">特集　') && topHtml.includes('<a href="/christmas/">クリスマス</a>'), '季節の特集：いちばん下にリンク');
  ok(!readFileSync('dist/chiikawa/new/index.html', 'utf8').includes('xmas%2F'), '季節の特集：季節の言葉で探したものは、作品の新着には出さない');
  ok(!files.includes(join('dist', 'fukubukuro', 'index.html')), '季節の特集：期間でなく、前にページがなかった季節のページは作らない');
  // 福袋の期間（11月）の見本：別の日付で作りなおして、名前・見出し・説明文・構造化データ・買い方メモへの1行を見る（見本データのときだけ）
  if (process.env.DATA_LATEST) {
    const out = mkdtempSync(join(tmpdir(), 'oshi-fukubukuro-'));
    const r = spawnSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, DATA_META: 'test/fixture-meta-fukubukuro.json', OUT_DIR: out }, encoding: 'utf8' });
    ok(r.status === 0, '福袋：11月の見本データでもページを作れる');
    const rd = (x) => (existsSync(join(out, x)) ? readFileSync(join(out, x), 'utf8') : '');
    const ck = rd('chiikawa/fukubukuro/index.html');
    const sr = rd('sanrio/fukubukuro/index.html');
    const hub = rd('fukubukuro/index.html');
    const ldOf = (h) => [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap((m) => [JSON.parse(m[1])].flat());
    ok(
      ck.includes('<title>ちいかわの福袋2027一覧｜ハッピーバッグ・予約受付中のものも｜推しグッズ入荷手帳</title>') &&
        ck.includes('<h1 class="tape">ちいかわの福袋2027</h1>') &&
        ck.includes('<meta name="description" content="ちいかわの福袋（ハッピーバッグ）を新しい順に並べた一覧です。予約受付中のものもあります。') &&
        ldOf(ck).some((x) => x['@type'] === 'CollectionPage' && x.name === 'ちいかわの福袋2027') &&
        !JSON.stringify(ldOf(ck)).includes('"Product"'),
      '福袋：作品のページの名前・見出し・説明文・構造化データ（予約受付中のものがある日）',
    );
    ok(sr.includes('<title>サンリオの福袋2027一覧｜楽天市場で買えるハッピーバッグ｜推しグッズ入荷手帳</title>') && sr.includes('<h1 class="tape">サンリオの福袋2027</h1>'), '福袋：予約受付中のものがない日の名前');
    ok(/<title>福袋2027一覧｜[^<]*などのキャラクターの福袋・ハッピーバッグ｜推しグッズ入荷手帳<\/title>/.test(hub) && hub.includes('<h1 class="tape">福袋2027</h1>') && ldOf(hub).some((x) => x['@type'] === 'CollectionPage' && x.name === '福袋2027'), '福袋：/fukubukuro/ の名前・見出し・構造化データ');
    {
      const secs = [...hub.matchAll(/<section id="([a-z0-9-]+)" data-mywork><h2>([^<]+)<\/h2>/g)];
      const links = [...hub.matchAll(/<a href="\/([a-z0-9-]+)\/fukubukuro\/">[^<]*をもっと見る<\/a>/g)].map((m) => m[1]);
      ok(secs.length >= 2 && secs.map((m) => m[1]).join() === links.join() && hub.includes("querySelectorAll('section[data-mywork]')"), `福袋：/fukubukuro/ の作品ごとの section に作品の id と data-mywork（わたしの推しの作品を上へ動かす印。HTML の順はそのまま・${secs.length}作品）`);
    }
    // サンリオも 2026-11 に公式の福袋の予定（2027年福袋の予約）が入ったので、2作品とも1行がある。/fukubukuro/ には出さない
    ok(ck.includes('<p class="more"><a href="/chiikawa/kaikata/#yotei">公式の福袋の予定はちいかわの買い方メモに</a></p>') && sr.includes('<p class="more"><a href="/sanrio/kaikata/#yotei">公式の福袋の予定はサンリオの買い方メモに</a></p>') && !hub.includes('/kaikata/#yotei') && ck.indexOf('kaikata/#yotei') < ck.indexOf('時点の価格'), '福袋：公式の福袋の予定がある作品だけ、時点の価格の前に買い方メモへの1行');
    // 福袋のメモ（作品の福袋のページの下。入荷メモと同じ形。件数・あおる言葉・外へのリンクを出さない）
    {
      const fm = ck.match(/<section class="memo"><h2>福袋のメモ<\/h2>[\s\S]*?<\/section>/)?.[0] ?? '';
      const lis = [...fm.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
      ok(fm && lis.length >= 2 && lis.length <= 5 && lis.every((t) => t.endsWith('。')) && fm.includes('<p class="asof">11月5日までに、このサイトが楽天市場で見つけた商品の記録から</p>') && ck.indexOf('kaikata/#yotei') < ck.indexOf(fm) && ck.indexOf(fm) < ck.indexOf('時点の価格') && ck.indexOf(fm) < ck.indexOf('<nav class="tsugi2"'), '福袋のメモ：ちいかわの福袋のページの下（買い方メモへの行のあと・つぎに見るより上）に2〜5行');
      ok(fm.includes('<a href="/chiikawa/yoyaku/">予約</a>の締切がいちばん近いのは12月10日') && fm.includes('受付中のものの発売・お届けは、12月'), '福袋のメモ：予約の締切と発売・お届けの月（予約はその作品の予約のページへ）');
      ok(!fm.includes('が多め') && !oomeOK({ '2026-12': 1, '2027-01': 1 }, ['2026-12', '2027-01']) && !oomeOK({ '2026-12': 3, '2027-01': 1 }, ['2026-12', '2027-01']) && !oomeOK({ '2026-12': 1 }, ['2026-12']) && oomeOK({ '2026-12': 2, '2027-01': 2 }, ['2026-12', '2027-01']) && oomeOK({ '2026-12': 2 }, ['2026-12']) && !oomeOK({}, []), '福袋のメモ：「が多め」は出す月のどれもが2件以上のときだけ（1件の月がまざるときは付けない）');
      ok(fm && !/\d+\s*件/.test(fm), '福袋のメモに件数（数字＋件）が出ていない');
      ok(fm && [...fm.matchAll(/href="([^"]*)"/g)].every((m) => /^\/(?!\/)/.test(m[1])), '福袋のメモのリンクがこのサイトの中だけ');
      ok(fm && !/定価|[%％]\s*オフ|最安値|残りわずか|今だけ|お早めに/.test(fm), '福袋のメモに定価・%オフ・最安値・残りわずか・今だけ・お早めにがない');
      ok(!sr.includes('福袋のメモ') && !hub.includes('福袋のメモ'), '福袋のメモ：2行より少ない作品と /fukubukuro/ には出さない');
    }
    // 「予約した」（#171）：作品の福袋のページは、予約帳にある商品（ykById）のカードにだけ /yoyaku/ と同じ data-y と「予約した」。並べかえの一覧（data-sort）の中のカードにつく
    {
      const ykBtn = '</a><button type="button" class="ykb" aria-pressed="false" hidden>予約した</button></li>';
      const grid = ck.match(/<ul class="grid" data-sort>[\s\S]*?<\/ul>/)?.[0] ?? '';
      const cards = [...grid.matchAll(/<li [^>]*>[\s\S]*?<\/li>/g)].map((m) => m[0]);
      const withY = cards.filter((c) => /^<li [^>]*data-y="/.test(c));
      ok(withY.some((c) => /^<li [^>]*data-y="m:fukut:1" data-yd=""/.test(c)) && withY.every((c) => /^<li [^>]*data-y="m:[^"]+" data-yd="(\d{4}-\d\d(-\d\d)?)?"/.test(c) && c.endsWith(ykBtn)), '福袋：作品の福袋のページの予約のカード（見本の fukut:1・発送の時期は発売の時期にしない）に「予約した」');
      ok(cards.some((c) => !c.includes('data-y=')) && cards.filter((c) => !c.includes('data-y=')).every((c) => !c.includes('class="ykb"')) && (ck.match(/class="ykb"/g) ?? []).length === withY.length, '福袋：予約帳にないカードには「予約した」を付けない');
      ok(!hub.includes('class="ykb"') && !hub.includes('data-y=') && !sr.includes('data-y="m:fukut:1"'), '福袋：/fukubukuro/ のまとめには「予約した」を付けない');
    }
    ok(!readFileSync('dist/chiikawa/christmas/index.html', 'utf8').includes('class="ykb"'), '季節の特集：福袋でない作品の特集のページには「予約した」を付けない');
    const hw11 = rd('chiikawa/hachiware/index.html');
    const fr11 = (h) => h.match(/<img class="bg-frame" src="\/art\/bingo-([a-z0-9-]+)-[0-9a-f]{8}\.webp"/)?.[1];
    ok(fr11(hw11) === 'frame-11' && fr11(rd('sanrio/hellokitty/index.html')) === (existsSync('src/art/bingo/frame-birthday.webp') ? 'frame-birthday' : 'frame-11') && rd('bingo/index.html').includes('"now":"2026-11"'), '入荷ビンゴ：月をかえると額が切りかわり、誕生日の月の推し（ハローキティ 11/1）は誕生日の額');
    // 先月のまとめ（11月の見本で、10月のまとめのページができる）
    {
      const sum = rd('bingo/2026-10/index.html');
      const main = sum.match(/<main[\s\S]*<\/main>/)?.[0] ?? '';
      const desc = sum.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
      const sm11 = rd('sitemap.xml');
      ok(sum.includes('<title>2026年10月の入荷ビンゴのまとめ｜') && sum.includes('<h1 class="tape">2026年10月の入荷ビンゴのまとめ</h1>') && sm11.includes('/bingo/2026-10/</loc>') && (process.env.SITE_MODE !== 'production' || (!/<meta name="robots" content="noindex/.test(sum) && sum.includes('<link rel="canonical" href="https://nyuka-techo.com/bingo/2026-10/">'))), '先月のまとめ：11月になると /bingo/2026-10/ ができ、検索に出す（サイトマップに入る）');
      ok(desc.length >= 80 && desc.length <= 120 && desc.includes('2026年10月') && /\d+人/.test(desc), `先月のまとめ：説明文はその月の数字を入れて80〜120字（${desc.length}字）`);
      ok(main.includes('<h2>印が多かった推しキャラ</h2>') && main.includes('<h2>作品ごとの印</h2>') && main.includes('<h2>種類ごとの推しキャラの人数</h2>') && main.includes('いちばん早くビンゴになったのはクロミ（サンリオ）で、10月5日') && main.includes('<a href="/chiikawa/hachiware/">ハチワレ</a><span>ちいかわ・印6マス・そろった列3</span>'), '先月のまとめ：上位の推し（推しキャラのページへ）・作品・種類・いちばん早いビンゴ');
      ok((main.match(/<table class="kk-book"><tbody>[\s\S]*?<\/tbody>/)?.[0].match(/<tr>/g) ?? []).length <= 10, '先月のまとめ：推しは上位10人まで');
      {
        const cssA = readFileSync('src/themes/a-techo.css', 'utf8');
        const myJs = readFileSync('src/my.js', 'utf8');
        ok(main.includes('<section id="oshi"><h2>印が多かった推しキャラ</h2>') && (main.match(/<section id=/g) ?? []).length === 1 && main.includes('<section><h2>作品ごとの印</h2>') && main.includes('<section><h2>種類ごとの推しキャラの人数</h2>'), '先月のまとめ：id="oshi" は「印が多かった推しキャラ」の section だけ（#160）');
        ok(myJs.includes('#oshi tbody > tr') && /#oshi tr\[data-my\] td>a\{background:var\(--pen\) no-repeat center\/100% 34px\}/.test(cssA) && !/tr\[data-my\][^{]*\{[^}]*(padding|margin)/.test(cssA), '先月のまとめ：わたしの推しの行（data-my）の名前にペンの丸（background だけ・#160）');
      }
      ok(main && !/rakuten|円|https?:|<img|\bitem\b/.test(main), '先月のまとめ：まとめのページに商品の情報がない（楽天の商品・値段・画像なし）');
      ok(main && !/件/.test(main), '先月のまとめ：件数（商品の数）が出ていない');
      ok(!existsSync(join(out, 'bingo/2026-11/index.html')), '先月のまとめ：今の月のページは作らない');
      const old = rd('bingo/2025-08/index.html');
      ok(old && (process.env.SITE_MODE !== 'production' || /<meta name="robots" content="noindex,follow">/.test(old)) && !sm11.includes('/bingo/2025-08/'), '先月のまとめ：記録から消えた月もまとめから作り、印のある推しが10人より少ない月は noindex,follow でサイトマップから外す');
      // つぎに見る：となりの月のまとめ（2025-08 ← 2026-09 → 2026-10。まとめのない月はとばす・自分のページへはつながない）
      const nav = (h) => h.match(/<nav class="tsugi2" aria-label="つぎに見る"><h2>つぎに見る<\/h2><ul>(.*?)<\/ul><\/nav>/)?.[1] ?? '';
      const row = (w, ym) => `<li><span>${w}</span><a href="/bingo/${ym}/">${Number(ym.slice(0, 4))}年${Number(ym.slice(5, 7))}月の入荷ビンゴのまとめ</a></li>`;
      const sep = rd('bingo/2026-09/index.html');
      ok(
        nav(sep) === row('前の月のまとめ', '2025-08') + row('次の月のまとめ', '2026-10') &&
          nav(old) === row('次の月のまとめ', '2026-09') &&
          nav(sum) === row('前の月のまとめ', '2026-09') &&
          [['2025-08', old], ['2026-09', sep], ['2026-10', sum]].every(([ym, h]) => !nav(h).includes(`/bingo/${ym}/`)) &&
          main.indexOf('<a href="/bingo/">今月の入荷ビンゴ</a>') < main.indexOf('<nav class="tsugi2"'),
        '先月のまとめ：つぎに見るに、となりの月のまとめ（いちばん古い月は次の月だけ・いちばん新しい月は前の月だけ・自分のページなし）',
      );
      const f11 = feedCheck(rd('feed.xml'));
      ok(f11.good && f11.paths.includes('/bingo/2026-10/') && f11.dates[f11.paths.indexOf('/bingo/2026-10/')] === '2026-11-01T00:00:00+09:00' && !f11.paths.includes('/bingo/2025-08/'), '更新のお知らせ：検索に出す先月のまとめ（次の月の1日）は入れ、noindex のまとめの月（印のある推しが10人より少ない）は入れない');
      const bp11 = rd('bingo/index.html');
      ok(/<section class="memo"><h2>前の月のまとめ<\/h2><ul><li><a href="\/bingo\/2026-10\/">2026年10月の入荷ビンゴのまとめ<\/a><\/li><li><a href="\/bingo\/2026-09\/">/.test(bp11), '先月のまとめ：/bingo/ の下のほうに前の月のまとめ（新しい月から）');
    }
    ok(hw11.includes('<h2>ハチワレの11月の入荷ビンゴ</h2>') && hw11.includes('<p class="bg-log">今月はまだ印がありません</p>') && !hw11.includes('class="bg-c st-on"') && hw11.includes('data-m="2026-11"'), '入荷ビンゴ：月が変わると新しいカード（印がないときは1行だけ）');
    rmSync(out, { recursive: true, force: true });
  }
  {
    // 見本の記録（test/fixture-season-seen.json）では、お正月の特集にちいかわ・サンリオのページがあった
    const later = readFileSync('dist/chiikawa/oshougatsu/index.html', 'utf8');
    const hub = readFileSync('dist/oshougatsu/index.html', 'utf8');
    ok(later.includes('<title>ちいかわのお正月グッズ（次は12月1日から）｜') && later.includes('<body class="dk s-oshougatsu">') && later.includes('<p class="next">次は2026年12月1日から</p>') && later.includes('<section class="dks s-christmas">'), '季節の特集：前にページがあった季節は、期間外も「次は◯月◯日から」のページで残し、いまの特集を並べる');
    ok(hub.includes('<p class="next">次は2026年12月1日から</p>') && readFileSync('dist/sanrio/oshougatsu/index.html', 'utf8').includes('<h2>サンリオグッズ新着</h2>') && !readFileSync('dist/sitemap.xml', 'utf8').includes('/oshougatsu/'), '季節の特集：期間外のまとめのページも残す・いまの特集がない作品は新着・サイトマップには入れない');
  }
  ok(!readFileSync('dist/about/index.html', 'utf8').includes('class="stk'), '季節の特集：ふつうのページにはシールをはらない');
  // 検索の言葉に合わせたページ
  const chiTop = readFileSync('dist/chiikawa/index.html', 'utf8');
  ok(chiTop.includes('<title>ちいかわグッズの通販・新着まとめ（予約・再入荷・人気ランキング）｜') && chiTop.includes('<nav class="cats" aria-label="選び方"><h2>選び方</h2>'), '作品のページ：名前に「通販」、選び方のボタン');
  ok(/<title>ちいかわのぬいぐるみ(（[^）]+）)?通販・新着一覧｜/.test(readFileSync('dist/chiikawa/nuigurumi/index.html', 'utf8')), 'カテゴリ：名前に種類と「通販」');
  const rk = readFileSync('dist/chiikawa/ranking/index.html', 'utf8');
  ok(rk.includes('<title>ちいかわグッズの人気ランキング（楽天市場のランキング・レビューの数）｜') && rk.includes('<h2>楽天のランキングに入っているもの</h2>') && rk.includes('<h2>レビューが多いもの</h2>') && chiTop.includes('<li><a href="/chiikawa/ranking/">人気ランキング</a></li>'), '人気ランキングのページ');
  const ot = readFileSync('dist/chiikawa/otona/index.html', 'utf8');
  ok(ot.includes('<title>大人向けちいかわグッズ') && ot.includes('<h1 class="tape">大人向けのちいかわグッズ</h1>') && ot.includes('長財布 レディース') && !ot.includes('キッズ'), '大人向けのページ（キッズ用は入れない）');
  const kd = readFileSync('dist/chiikawa/kids/index.html', 'utf8');
  ok(kd.includes('<title>子ども向けちいかわグッズ（キッズ・小学生・ベビー）｜') && kd.includes('キッズ Tシャツ'), '子ども向けのページ');
  const eg = readFileSync('dist/chiikawa/eiga/index.html', 'utf8');
  ok(eg.includes('<title>映画ちいかわ 人魚の島のひみつのグッズ（人魚・セイレーン）｜') && (eg.match(/item\.rakuten\.co\.jp%2Feiga%2F/g) ?? []).length === 6 && chiTop.includes('<li><a href="/chiikawa/eiga/">映画ちいかわ</a></li>'), '話題：映画ちいかわのページ');
  const tc = readFileSync('dist/chiikawa/techo/index.html', 'utf8');
  ok(tc.includes('<title>ちいかわの手帳・カレンダー2027｜') && tc.includes('<body class="dk s-techo">') && tc.includes('手帳 2027 B6') && !tc.includes('手帳 2026 去年'), '季節の特集：来年の手帳・カレンダーのページ（去年のものは入れない）');
  // ご当地
  const go = readFileSync('dist/chiikawa/gotouchi/index.html', 'utf8');
  ok(go.includes('<title>ご当地ちいかわ一覧｜都道府県ごとのグッズ（北海道・') && go.includes('<body class="dk s-gotouchi">') && go.includes('<section id="hokkaido-tohoku"><h2>北海道・東北</h2><section class="gp" id="p-hokkaido"><h3>北海道</h3>') && go.includes('<section id="kyushu-okinawa"><h2>九州・沖縄</h2>') && go.includes('<a href="#p-osaka">大阪</a>') && go.includes('<section id="sonohoka"><h2>地名が商品名にないもの</h2>'), 'ご当地：地方の中を都道府県ごとに分けたページと目次');
  ok(go.indexOf('id="hokkaido-tohoku"') < go.indexOf('id="kinki"') && go.indexOf('id="p-kyoto"') < go.indexOf('id="p-osaka"') && go.indexOf('id="kinki"') < go.indexOf('id="kyushu-okinawa"'), 'ご当地：北から南の順');
  {
    const sn = readFileSync('dist/snoopy/gotouchi/index.html', 'utf8');
    const ld = JSON.parse(sn.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    const col = [ld].flat().find((x) => x['@type'] === 'CollectionPage');
    const toc = sn.match(/<nav class="gtoc"[^>]*>(.*?)<\/nav>/s)?.[1] ?? '';
    ok(
      /<title>ご当地スヌーピー一覧｜都道府県ごとのグッズ（[^<]*など）｜/.test(sn) && sn.includes('<h1 class="tape">ご当地スヌーピー一覧</h1>') && sn.includes('<meta property="og:title" content="ご当地スヌーピー一覧｜') && sn.includes('content="スヌーピーのご当地グッズを、都道府県ごとに北から南へ並べた一覧です。'),
      'ご当地：title・h1・og:title・説明文が「ご当地スヌーピー一覧」',
    );
    ok(toc.indexOf('#p-hokkaido') >= 0 && toc.indexOf('#p-hokkaido') < toc.indexOf('#p-tokyo') && toc.indexOf('#p-tokyo') < toc.indexOf('#p-yamanashi') && toc.indexOf('#p-yamanashi') < toc.indexOf('#p-okinawa') && !toc.includes('#p-kyoto'), 'ご当地：都道府県の目次（見つかった都道府県だけ・北から南）');
    ok(sn.includes('<section class="gp" id="p-yamanashi"><h3>山梨</h3>') && !sn.includes('id="p-shizuoka"'), 'ご当地：富士急ハイランドは山梨');
    ok(col?.name === 'ご当地スヌーピー一覧' && col.hasPart?.some((x) => x['@type'] === 'WebPageElement' && x.url.endsWith('/snoopy/gotouchi/#p-tokyo')) && !JSON.stringify(ld).includes('"Product"'), 'ご当地：構造化データ（CollectionPage と都道府県の節。商品は入れない）');
    // ページの顔の絵（検索のサムネイルの候補）：ページの上の絵・og:image・構造化データの primaryImageOfPage が同じ絵の組
    ok(
      /<p class="yomi-hero"><img src="\/art\/a2-gotouchi-[0-9a-f]{8}\.webp" width="1200" height="600" alt="[^"]+"/.test(sn) &&
        /<meta property="og:image" content="https:\/\/nyuka-techo\.com\/art\/a2-gotouchi-og-[0-9a-f]{8}\.jpg">/.test(sn) &&
        /\/art\/a2-gotouchi-og-[0-9a-f]{8}\.jpg$/.test(col?.primaryImageOfPage?.url ?? '') &&
        col.primaryImageOfPage.width === 1200 &&
        readFileSync('dist/gotouchi/index.html', 'utf8').includes('<p class="yomi-hero"><img src="/art/a2-gotouchi-'),
      'ご当地：ページの顔の絵（上の絵・og:image・構造化データの primaryImageOfPage）',
    );
    ok(
      readdirSync('dist/art').some((f) => /^a2-gotouchi-og-[0-9a-f]{8}\.jpg$/.test(f)) && readdirSync('dist/art').some((f) => /^a2-gotouchi-[0-9a-f]{8}\.webp$/.test(f)),
      'ご当地：絵のファイル（webp と og の jpg）が /art/ にある',
    );
    ok(readFileSync('dist/gotouchi/index.html', 'utf8').includes('<title>ご当地グッズ一覧｜') && readFileSync('dist/gotouchi/index.html', 'utf8').includes('<a href="/snoopy/gotouchi/">ご当地スヌーピー一覧</a>'), 'ご当地：/gotouchi/ の名前と作品ごとの一覧へのリンク');
  }
  {
    // ご当地キティ（サンリオの gotouchiSub）：商品名にキティがあるご当地だけ
    const kt = readFileSync('dist/sanrio/gotouchi/kitty/index.html', 'utf8');
    const ld = [JSON.parse(kt.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])].flat();
    const crumbs = ld.find((x) => x['@type'] === 'BreadcrumbList')?.itemListElement.map((x) => x.name).join('>');
    ok(
      /<title>ご当地キティ一覧｜都道府県ごとのハローキティのご当地グッズ（[^<]*など）｜推しグッズ入荷手帳<\/title>/.test(kt) &&
        kt.includes('<h1 class="tape">ご当地キティ一覧</h1>') &&
        kt.includes('<meta name="description" content="ハローキティのご当地グッズを、都道府県ごとに北から南へ並べた一覧です。') &&
        crumbs === 'トップ>サンリオ>ご当地>キティ' &&
        kt.includes('<a href="/sanrio/gotouchi/">ご当地</a>／<span>キティ</span>') &&
        ld.some((x) => x['@type'] === 'CollectionPage' && x.name === 'ご当地キティ一覧'),
      'ご当地キティ：title・h1・説明文・パンくず・構造化データ',
    );
    ok((kt.match(/gotouchik%2F/g) ?? []).length === 7 && !kt.includes('gotouchik%2F8%2F') && !kt.includes('gotouchik%2F9%2F') && kt.includes('gotouchik%2F4%2F'), 'ご当地キティ：キティ（KITTY も）のご当地だけ。ほかのキャラと「ご当地本舗」は入れない');
    const sg = readFileSync('dist/sanrio/gotouchi/index.html', 'utf8');
    ok(
      /<title>ご当地サンリオ・ご当地キティ一覧｜都道府県ごとのグッズ（[^<]*など）｜/.test(sg) && sg.includes('<h1 class="tape">ご当地サンリオ一覧</h1>') && sg.includes('<p class="more"><a href="/sanrio/gotouchi/kitty/">ご当地キティだけを見る</a></p><nav class="gtoc"'),
      'ご当地キティ：サンリオのご当地の名前と、目次の上の入口',
    );
    ok(readFileSync('dist/sanrio/hellokitty/index.html', 'utf8').includes('<p class="more"><a href="/sanrio/gotouchi/kitty/">ご当地キティ一覧</a></p>') && !readFileSync('dist/snoopy/gotouchi/index.html', 'utf8').includes('/kitty/'), 'ご当地キティ：キティのページから入口・ほかの作品には出さない');
    const sanrioCfg = chars.find((c) => c.slug === 'sanrio');
    ok(JSON.stringify(sanrioCfg.fetch?.gotouchiKeywords) === '["ご当地キティ"]' && chars.filter((c) => c.fetch?.gotouchiKeywords).length === 1, 'ご当地キティ：「ご当地キティ」でも探すのはサンリオだけ');
  }
  ok(!readFileSync('dist/chiikawa/new/index.html', 'utf8').includes('gotouchi%2F'), 'ご当地：ご当地で探したものは、作品の新着には出さない');
  {
    // 作品のトップの入荷メモの下に、記事の works にその作品がある読みもの（新しい順に3本まで）。works のない作品には出さない（#74）
    const arts = readJson('config/yomimono.json', []);
    const po = readFileSync('dist/pokemon/index.html', 'utf8');
    const ch = readFileSync('dist/chiikawa/index.html', 'utf8');
    const wl = (a) => `<p class="more"><a href="/yomimono/${a.slug}/">`;
    const withWorks = arts.filter((a) => a.works?.length);
    ok(po.includes('<p class="more"><a href="/yomimono/toreka-cheki/">ポケモンのトレカとチェキの収納（読みもの）</a></p>') && withWorks.every((a) => !ch.includes(wl(a))) && !arts.some((a) => a.works?.includes('chiikawa')), '読みもの：works のある作品のトップに読みものの行が出て、works のない作品には出ない');
    const tops = readdirSync('dist').filter((d) => existsSync(`dist/${d}/index.html`) && existsSync(`dist/${d}/new/index.html`));
    ok(tops.every((d) => {
      const s = readFileSync(`dist/${d}/index.html`, 'utf8');
      const mine = arts.filter((a) => a.works?.includes(d) && !(a.linkFrom?.work === d && a.linkFrom.pages?.includes('top')));
      return mine.length <= 3 ? mine.every((a) => s.includes(wl(a))) : mine.filter((a) => s.includes(wl(a))).length === 3;
    }), '読みもの：作品のトップの読みものの行は works のとおりで、3本まで');
  }
  {
    // 読みもの「ご当地スヌーピーの買える場所と集め方」へ、スヌーピーのご当地・買い方メモ・トップからつなぐ（#16）
    const yl = '<p class="more"><a href="/yomimono/gotouchi-snoopy/">ご当地スヌーピーはどこで売ってる？（読みもの）</a></p>';
    const sn = readFileSync('dist/snoopy/gotouchi/index.html', 'utf8');
    ok(sn.includes(yl + '<nav class="gtoc"') && readFileSync('dist/snoopy/kaikata/index.html', 'utf8').includes(yl) && readFileSync('dist/snoopy/index.html', 'utf8').includes(yl) && !readFileSync('dist/chiikawa/gotouchi/index.html', 'utf8').includes('gotouchi-snoopy'), '読みもの：ご当地スヌーピーの記事へ、スヌーピーのご当地・買い方メモ・トップからつなぐ');
    const ys = readFileSync('dist/yomimono/gotouchi-snoopy/index.html', 'utf8');
    ok((ys.match(/<button type="button" data-p="[a-z]+" aria-pressed="false">/g) ?? []).length === 47 && (ys.match(/<rect class="fg-w" data-p="[a-z]+"/g) ?? []).length === 47 && ys.includes('<a href="/snoopy/gotouchi/">ご当地スヌーピー一覧</a>'), '読みもの：集めた都道府県のチェック（47のチェック欄と地図のマス）と一覧へのリンク');
    // 都道府県ごとの買える場所（#46）：記事の県の見出し（地方の h2 の中の h3、id は一覧と同じ p-<ローマ字>）へ、一覧とチェックの道具からつなぐ
    const heads = [...ys.matchAll(/<h3 id="(p-[a-z]+)">([^<]+)<\/h3>/g)].map((m) => m[1]);
    const order = AREAS.flatMap((a) => a.prefs).map(prefId);
    ok(heads.length >= 10 && heads.every((id) => order.includes(id)) && heads.every((id, i) => i === 0 || order.indexOf(heads[i - 1]) < order.indexOf(id)) && AREAS.some((a) => ys.includes(`<h2 id="${a.slug}">`)), `読みもの：ご当地スヌーピーの県の見出しは北から南・一覧と同じ id（${heads.length}県）`);
    const listed = [...sn.matchAll(/<section class="gp" id="(p-[a-z]+)"><h3>[^<]+<\/h3>(<p class="more"><a href="\/yomimono\/gotouchi-snoopy\/#(p-[a-z]+)">)?/g)];
    ok(listed.length > 0 && listed.every((m) => (heads.includes(m[1]) ? m[3] === m[1] : !m[2])) && listed.some((m) => m[2]) && listed.some((m) => !m[2]), 'ご当地スヌーピー一覧：記事に見出しのある県にだけ、記事の同じ県へのリンク（飛び先の id が記事にある）');
    ok(!readFileSync('dist/sanrio/gotouchi/kitty/index.html', 'utf8').includes('/yomimono/gotouchi-snoopy/#') && !readFileSync('dist/chiikawa/gotouchi/index.html', 'utf8').includes('/yomimono/gotouchi-snoopy/#'), 'ご当地：ほかの作品とキティの一覧には、県のリンクを出さない');
    const jump = ys.match(/<div class="gtr gs-to">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const jumpIds = [...jump.matchAll(/href="#(p-[a-z]+)"/g)].map((m) => m[1]);
    ok(jumpIds.length === heads.length && jumpIds.every((id, i) => id === heads[i]) && ys.indexOf('class="gtr gs-to"') < ys.indexOf('class="fit-out"'), 'チェックの道具：売り場を書いた県の名前から、記事の県の見出しへ飛べる');
    ok(readFileSync('dist/privacy/index.html', 'utf8').includes('集めた都道府県のチェックも、見ている端末のブラウザの中だけに保存します'), '読みもの：プライバシーポリシーに、チェックをブラウザの中だけに残すことを書く');
    // ご当地の一覧の「持ってる」のチェック（#95）：県の見出しごとに1つ（JS が動くまでかくす）。県の id だけを端末の ot-gotouchi-<作品> に残し、スヌーピーは読みものの道具と同じ名前
    const gjs = readFileSync('src/gotouchi.js', 'utf8');
    const gpk = (h) => [...h.matchAll(/<section class="gp" id="p-([a-z]+)"><h3>[^<]+<\/h3>(?:<p class="more">.*?<\/p>)?<button type="button" class="gpk" data-p="([a-z]+)" aria-pressed="false" hidden>持ってる<\/button>/g)];
    const gpn = (h) => (h.match(/<section class="gp" /g) ?? []).length;
    const sg2 = readFileSync('dist/sanrio/gotouchi/kitty/index.html', 'utf8');
    const ch2 = readFileSync('dist/chiikawa/gotouchi/index.html', 'utf8');
    ok(
      [sn, sg2, ch2].every((h) => gpn(h) > 0 && gpk(h).length === gpn(h) && gpk(h).every((m) => m[1] === m[2]) && h.includes('src/gotouchi.js') === false && h.includes("querySelector('[data-gk]')")) &&
        sn.includes('data-gk="ot-gotouchi-snoopy"') && sg2.includes('data-gk="ot-gotouchi-kitty"') && ch2.includes('data-gk="ot-gotouchi-chiikawa"') && !readFileSync('dist/gotouchi/index.html', 'utf8').includes('class="gpk"'),
      'ご当地の一覧：県の見出しごとに「持ってる」のチェック（作品ごとの名前で残す。スヌーピーは読みものの道具と同じ。ご当地のまとめには置かない）',
    );
    ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(gjs) && (gjs.match(/setItem\(/g) ?? []).length === 2 && gjs.includes("S.setItem(KEY, a.join(','))") && gjs.includes("S.setItem('ot-t', '1')") && /if \(\/\^\[a-z\]\+\$\/\.test\(p\)\) got\[p\] = 1/.test(gjs) && gjs.includes("b.getAttribute('data-p')"), 'ご当地の一覧のチェック：どこにも送らず、残すのは県の id だけ（商品の番号・名前・URL を残さない）');
    // 「持ってない県だけ」（#119）：県が3つ以上の一覧の目次のすぐ下に hidden で1つ。かくすだけで、新しく残すものはない。ご当地のまとめには置かない
    const GMO = '</nav><div class="flt gmo" hidden><ul class="chips"><li><button type="button" aria-pressed="false">持ってない県だけ</button></li></ul></div><p class="asof gmo-all" hidden>この一覧の県は、どれも「持ってる」にしてあります</p>';
    ok(
      [sn, sg2, ch2].every((h) => (h.match(/class="flt gmo"/g) ?? []).length === (h.includes('<nav class="gtoc"') ? 1 : 0) && (!h.includes('class="flt gmo"') || h.includes(GMO))) && sn.includes(GMO) && !readFileSync('dist/gotouchi/index.html', 'utf8').includes('gmo') && gjs.includes("document.querySelector('.gmo')") && !/only[^\n]*setItem|setItem[^\n]*only/.test(gjs),
      'ご当地の一覧：「持ってない県だけ」は目次のすぐ下に hidden で1つ。押したかどうかは残さない。ご当地のまとめには置かない',
    );
    // 「持ってる県を画像で保存」（#149）：ご当地の一覧ごとに hidden で1つ（「持ってない県だけ」のすぐ下）。gkpref は47都道府県の id と名前だけ（商品名・値段・URL は入れない）
    const gkp = (h) => {
      try {
        return JSON.parse(h.match(/<script type="application\/json" id="gkpref">(.*?)<\/script>/)?.[1] ?? 'null');
      } catch {
        return null;
      }
    };
    ok(
      [sn, sg2, ch2].every((h) => {
        const g = gkp(h);
        const flat = Array.isArray(g) ? g.flat() : [];
        return (
          (h.match(/class="gsv"/g) ?? []).length === 1 &&
          h.includes('<p class="gsv" hidden data-gt="ご当地') &&
          (!h.includes(GMO) || h.includes(GMO + '<p class="gsv" hidden')) &&
          (h.match(/id="gkpref"/g) ?? []).length === 1 &&
          g.length === 6 &&
          flat.length === 47 &&
          new Set(flat.map((q) => q[0])).size === 47 &&
          flat.every((q) => Array.isArray(q) && q.length === 2 && /^[a-z]+$/.test(q[0]) && /^[\u4e00-\u9fff]{2,3}$/.test(q[1]))
        );
      }) &&
        sn.includes('data-gt="ご当地スヌーピーの持ってる県"') &&
        !/id="gkpref"|class="gsv"/.test(readFileSync('dist/gotouchi/index.html', 'utf8')) &&
        gjs.includes("'oshi-gotouchi-' + KEY.slice(12) + '.png'") &&
        (gjs.match(/setItem\(/g) ?? []).length === 2,
      'ご当地の一覧：「持ってる県を画像で保存」は hidden で1つ、47都道府県の id と名前だけを埋める（商品の情報なし・ご当地のまとめには置かない・新しく残すものはない）',
    );
    ok(readFileSync('dist/privacy/index.html', 'utf8').includes('ご当地グッズの一覧の「持ってる」のチェックも同じ'), 'ご当地の一覧のチェック：プライバシーポリシーに1文');
    // ご当地の一覧の「都道府県ごとの見つけた記録」（#107）：見本の記録（test/fixture-gotouchi-seen.json）にだけある長崎も文字で出る
    const kr = (h) => h.match(/<section id="kiroku"><h2>都道府県ごとの見つけた記録<\/h2><table class="kk-book">(.*?)<\/table><p class="asof">(.*?)<\/p><\/section>/)?.slice(1) ?? [];
    const [snT, snAsof] = kr(sn);
    const krNames = (t) => [...(t ?? '').matchAll(/<tr data-p="[a-z]+"><th scope="row">(?:<a href="#p-[a-z]+">)?([^<]+)/g)].map((m) => m[1]);
    const prefOrder = AREAS.flatMap((a) => a.prefs);
    ok(
      !!snT && krNames(snT).includes('長崎') && krNames(snT).includes('北海道') && snT.includes('<tr data-p="nagasaki"><th scope="row">長崎</th><td class="kd">2026年<wbr>8月10日</td><td class="kd">2026年<wbr>9月20日</td></tr>') && snT.includes('<a href="#p-hokkaido">北海道</a></th><td class="kd">2026年<wbr>9月1日</td>') &&
        krNames(snT).every((n, i, a) => i === 0 || prefOrder.indexOf(a[i - 1]) < prefOrder.indexOf(n)) && /^\d+\/\d+までに、このサイトが楽天市場で見つけたご当地スヌーピーの記録から$/.test(snAsof) && snT.includes('<th scope="col">初めて見つけた日</th><th scope="col">最後に見た日</th>'),
      'ご当地の記録の表：/snoopy/gotouchi/ に北から南の順で出て、記録にだけある県（長崎）は文字だけ。日付は「2026年11月11日」の形',
    );
    const gpages = [sn, sg2, ch2, readFileSync('dist/sanrio/gotouchi/index.html', 'utf8')];
    ok(gpages.every((h) => { const [t] = kr(h); return !t || !/\d+件/.test(t); }), 'ご当地の記録の表：件数（数字＋件）を出さない');
    ok(gpages.every((h) => { const [t] = kr(h); if (!t) return true; const hrefs = [...t.matchAll(/href="([^"]*)"/g)].map((m) => m[1]); return hrefs.length > 0 && hrefs.every((x) => /^#p-[a-z]+$/.test(x) && h.includes(`<section class="gp" id="${x.slice(1)}">`)); }), 'ご当地の記録の表：リンクはこのページの中の #p- だけ（いま商品のある県の見出しへ）');
    ok(gpages.every((h) => !h.includes('id="kiroku"') || (h.indexOf('id="kiroku"') > h.lastIndexOf('<section class="gp"') && h.indexOf('id="kiroku"') > (h.indexOf('id="sonohoka"')) && !/id="kiroku"[\s\S]*class="gpk"/.test(h))) && !readFileSync('dist/gotouchi/index.html', 'utf8').includes('id="kiroku"'), 'ご当地の記録の表：都道府県の節と「地名が商品名にないもの」のあと。「持ってる」は付けない。ご当地のまとめには置かない');
    // 見つけた記録の表の「持ってる」の県のペンの丸（#151）：tr の data-p は県の id だけ。gotouchi.js が data-got を付け、CSS は目次と同じペンの丸を th の background だけに
    {
      const gjs = readFileSync('src/gotouchi.js', 'utf8');
      const css = readFileSync('src/themes/a-techo.css', 'utf8');
      ok(
        gpages.every((h) => { const [t] = kr(h); if (!t) return true; const rows = [...t.matchAll(/<tr( [^>]*)?>/g)].slice(1).map((m) => m[1] ?? ''); return rows.length > 0 && rows.every((a) => /^ data-p="[a-z]+"$/.test(a)); }) &&
          gjs.includes("document.querySelectorAll('#kiroku tr[data-p]')") && /#kiroku tr\[data-p\][\s\S]*?setAttribute\('data-got', ''\)[\s\S]*?removeAttribute\('data-got'\)/.test(gjs) &&
          css.includes('.kk-book tr[data-got] th{background:var(--pen) no-repeat center 4px/100% 34px,var(--lav2)}') && !/tr\[data-got\][^{]*\{[^}]*(padding|margin|width|white-space)/.test(css),
        'ご当地の記録の表：行に県の id（data-p）だけ。「持ってる」の県の名前に目次と同じペンの丸（background だけ）',
      );
    }
    // ご当地のまとめの「新しく見つけた県」（#124）：見本の記録にだけある鹿児島（スヌーピー）は文字だけで出る
    const gtAll = readFileSync('dist/gotouchi/index.html', 'utf8');
    const npM = gtAll.match(/<section class="memo"><h2>新しく見つけた県<\/h2><ul>(.*?)<\/ul><p class="asof">(.*?)<\/p><\/section>/);
    const npLis = [...(npM?.[1] ?? '').matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
    const npDates = npLis.map((t) => t.match(/^(\d+)月(\d+)日、/)).map((m) => (m ? Number(m[1]) * 100 + Number(m[2]) : -1));
    ok(
      !!npM && npLis.length >= 2 && npLis.length <= 5 && npLis.includes('10月17日、ご当地スヌーピーで鹿児島県。') && npLis.includes('10月17日、ご当地スヌーピーで<a href="/snoopy/gotouchi/#p-yamanashi">山梨県</a>。') &&
        npLis.every((t) => /^\d+月\d+日、ご当地[^、。<]+で(<a href="[^"]+">)?[^<。]+[都道府県](<\/a>)?。$/.test(t)) && npDates.every((d, i, a) => d > 0 && (i === 0 || a[i - 1] >= d)) &&
        /^\d+\/\d+までに、このサイトが楽天市場で見つけたご当地グッズの記録から$/.test(npM[2]) && !/限定|今だけ|お早めに/.test(npM[0]),
      'ご当地のまとめ：「新しく見つけた県」が新しい順に5行まで出て、記録にだけある県（鹿児島）は文字だけ',
    );
    ok(!!npM && !/\d+件/.test(npM[0]), 'ご当地のまとめの「新しく見つけた県」：件数（数字＋件）を出さない');
    ok(
      !!npM && [...npM[0].matchAll(/href="([^"]*)"/g)].map((m) => m[1]).every((x) => {
        const m = x.match(/^(\/[a-z0-9-]+\/gotouchi\/(?:[a-z0-9-]+\/)?)#(p-[a-z]+)$/);
        return m && existsSync(`dist${m[1]}index.html`) && readFileSync(`dist${m[1]}index.html`, 'utf8').includes(`<section class="gp" id="${m[2]}">`);
      }),
      'ご当地のまとめの「新しく見つけた県」：リンクはこのサイトのご当地の一覧の #p- だけ（いまある県の節へ）',
    );
    ok(!!npM && gtAll.indexOf(npM[0]) > gtAll.lastIndexOf('一覧</a></p></section>') && gtAll.indexOf(npM[0]) < gtAll.indexOf('時点の価格</p>') && gpages.every((h) => !h.includes('新しく見つけた県')), 'ご当地のまとめの「新しく見つけた県」：作品ごとの節のあと・時点の価格の行より上。作品ごとの一覧には置かない');
    ok(/const NEW_PREF_SKIP = 14;/.test(readFileSync('scripts/build.mjs', 'utf8')) && /if \(lines\.length < 2\) return '';\n  return `<section class="memo"><h2>新しく見つけた県/.test(readFileSync('scripts/build.mjs', 'utf8')), 'ご当地のまとめの「新しく見つけた県」：記録の始めから14日は出さない・2行より少ないときは出さない');
    ok(/const MIN_KIROKU = 3;/.test(readFileSync('scripts/build.mjs', 'utf8')) && /if \(ids\.length < MIN_KIROKU\) return '';/.test(readFileSync('scripts/build.mjs', 'utf8')), 'ご当地の記録の表：記録のある県が3つより少ないときは出さない');
  }
  ok(topHtml.includes('<section class="dks s-gotouchi">') && topHtml.includes('<a href="/gotouchi/">ご当地グッズ</a>') && readFileSync('dist/chiikawa/index.html', 'utf8').includes('<li><a href="/chiikawa/gotouchi/">ご当地ちいかわ一覧</a></li>'), 'ご当地：トップ・作品のページ・いちばん下に入口');
  // 誕生日
  ok(topHtml.includes('<h2>もうすぐクロミの誕生日（10月31日）</h2>') && topHtml.includes('<a href="/search/?c=sanrio&amp;q=%E3%82%AF%E3%83%AD%E3%83%9F">クロミのグッズをもっと見る</a>'), '誕生日：近い推しキャラのグッズをトップに');
  const bd = readFileSync('dist/tanjoubi/index.html', 'utf8');
  ok(bd.includes('<li><time>10月31日</time>') && bd.includes('<li><time>2月29日</time><a href="/search/?c=sanrio&amp;q=%E3%83%9D%E3%83%81%E3%83%A3%E3%83%83%E3%82%B3">ポチャッコ</a><span>サンリオ・うるう年生まれ</span></li>') && bd.includes('<span>絵本が生まれた日</span>'), '誕生日：カレンダーに近い順で並ぶ');
  ok(topHtml.includes('<a href="/tanjoubi/">推しキャラの誕生日</a>'), '誕生日：いちばん下にリンク');
  // 誕生日が近い推しの節から、推しキャラのページの予約受付中の棚（#yoyaku）へ（#144）：棚があるページにだけ・トップには出さない
  {
    const secs = bd.match(/<section class="dks s-birthday">[\s\S]*?<\/section>/g) ?? [];
    const shelfOn = (p) => existsSync(`dist${p}index.html`) && readFileSync(`dist${p}index.html`, 'utf8').includes('<section class="shelf yk" id="yoyaku">');
    const bad = secs.filter((h) => {
      const more = h.match(/<p class="more"><a href="([^"]+)">([^<]+)のグッズをもっと見る<\/a>(.*?)<\/p>/);
      if (!more) return true;
      const [, href, name, rest] = more;
      const want = /^\/[^/?#]+\/[^/?#]+\/$/.test(href) && shelfOn(href);
      return rest !== (want ? `\u3000<a href="${href}#yoyaku">${name}の予約受付中</a>` : '');
    });
    const topSecs = topHtml.match(/<section class="dks s-birthday">[\s\S]*?<\/section>/g) ?? [];
    ok(secs.length > 0 && !bad.length && topSecs.every((h) => !h.includes('#yoyaku')), `誕生日：近い推しの節の「予約受付中」は、推しキャラのページに棚があるときだけ（${bad.length}件ずれ・トップには出さない）`);
    ok(!bd.includes('/sanrio/hellokitty/#yoyaku') && !shelfOn('/sanrio/hellokitty/'), '誕生日：予約の棚がない推し（見本のハローキティ）には予約受付中の行を出さない');
  }
  // 推し活カレンダー（今日から来月の終わりまで）と、スマホのカレンダーに入れるファイル（推しキャラの誕生日・季節のイベント・買い方メモの予定。楽天のデータは入れない）
  {
    const cal = readFileSync('dist/calendar/index.html', 'utf8');
    const main = cal.slice(cal.indexOf('<main'), cal.indexOf('</main>'));
    ok(cal.includes('<title>推し活カレンダー（2026年10月・11月）グッズの発売日・予約の締切・推しキャラの誕生日｜') && main.includes('<h2>2026年10月</h2><ul class="bd cal">') && main.includes('<h2>2026年11月</h2>') && !main.includes('<h2>2026年12月</h2>'), '推し活カレンダー：今日から来月の終わりまで、月ごと');
    ok(main.includes('<li><time datetime="2026-10-31">10/31（土）</time><a href="/search/?c=sanrio&amp;q=%E3%82%AF%E3%83%AD%E3%83%9F">クロミの誕生日</a><span>サンリオ</span></li>') && main.includes('<b>ハロウィン</b>') && main.includes('<li><time datetime="2026-10-20">10/20（火）</time><b>福袋の特集がはじまる</b></li>'), '推し活カレンダー：誕生日・季節のイベント・特集のはじまり');
    ok(main.includes('<a href="/chiikawa/hatsubai/">ちいかわの新作が発売</a><span>本 1件</span>') && main.includes('<a href="/chiikawa/yoyaku/">ちいかわの予約の締切</a><span>1件</span>'), '推し活カレンダー：楽天ブックスの発売日と、商品名に書いてある予約の締切');
    const days = [...main.matchAll(/<time datetime="(\d{4}-\d\d-\d\d)">/g)].map((m) => m[1]);
    ok(days.length > 0 && days.every((d, i) => i === 0 || days[i - 1] <= d) && days[0] >= '2026-10-18' && days.at(-1) <= '2026-11-30', '推し活カレンダー：日付の順で、今日より前は出さない');
    ok(!main.includes('<img') && !/href="https?:/.test(main) && main.includes('<a href="/calendar/oshi.ics">'), '推し活カレンダー：画像・外へのリンクなし、スマホのカレンダーに入れるリンク');
    const ICS_LINK = '<a href="/calendar/oshi.ics">推しキャラの誕生日と予定を、スマホのカレンダーに入れる</a>';
    ok(topHtml.includes('<li><a href="/calendar/">推し活カレンダー</a></li>') && topHtml.includes('<a href="/calendar/">推し活カレンダー</a>／') && bd.includes(ICS_LINK) && main.includes(ICS_LINK), '推し活カレンダー：トップの目次・いちばん下・誕生日のページから行ける（入口の文は「誕生日と予定」）');
    // 買い方メモの予定（日にちまで決まっていて、until が過ぎていないもの）。build.mjs と同じく記録を取った日で見る
    const metaPath = process.env.DATA_META ?? 'data/meta.json';
    const fetchedMs = existsSync(metaPath) ? Date.parse(JSON.parse(readFileSync(metaPath, 'utf8')).fetchedAt) : NaN;
    const today = new Date((Number.isFinite(fetchedMs) ? fetchedMs : Date.now()) + 9 * 3600000).toISOString().slice(0, 10);
    const kkShort = (t) => {
      const first = [...t.split('。')[0]];
      return first.length > 40 ? `${first.slice(0, 40).join('')}…` : first.join('');
    };
    const kkAll = chars
      .filter((c) => existsSync(`src/kaikata/${c.slug}.json`))
      .flatMap((c) => (readJson(`src/kaikata/${c.slug}.json`).events ?? []).map((e, i) => ({ c, e, uid: `kaikata-${c.slug}-${e.from}-${i}` })));
    const kkIn = kkAll.filter(({ e }) => /^\d{4}-\d\d-\d\d$/.test(e.from) && e.until >= today);
    const kkOut = kkAll.filter((x) => !kkIn.includes(x));
    const kkCal = kkIn.filter(({ e }) => e.from >= today && e.from <= '2026-11-30');
    ok(kkCal.length > 0 && kkCal.every(({ c, e }) => main.includes(`<a href="/${c.slug}/kaikata/#yotei">${esc(`${c.name}：${kkShort(e.text)}`)}</a>`)) && main.includes('<a href="/chiikawa/kaikata/#yotei">ちいかわ：千葉市の豊砂公園で、ちいかわクリスマスマーケットが開かれます</a>'), `推し活カレンダー：買い方メモの予定（${kkCal.length}件）が、作品の買い方メモの予定へのリンクで並ぶ`);
    const ics = readFileSync('dist/calendar/oshi.ics');
    const text = ics.toString('utf8');
    const lines = text.split('\r\n');
    ok(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && text.endsWith('END:VCALENDAR\r\n') && !text.replaceAll('\r\n', '').includes('\n') && lines.every((l) => Buffer.byteLength(l) <= 75), 'スマホのカレンダー：iCalendar の形（改行は CRLF、1行75バイトまで）');
    const unfolded = text.replaceAll('\r\n ', '');
    ok(unfolded.includes(`\r\nX-WR-CALNAME:推し活カレンダー（${settings.siteName}）\r\n`), 'スマホのカレンダー：名前は「推し活カレンダー（サイト名）」');
    const vevents = unfolded.split('BEGIN:VEVENT').slice(1);
    const uidOf = (v) => v.match(/\r\nUID:([^@\r]+)@/)[1];
    const birth = vevents.filter((v) => uidOf(v).startsWith('birthday-'));
    const season = vevents.filter((v) => uidOf(v).startsWith('season-'));
    const kk = vevents.filter((v) => uidOf(v).startsWith('kaikata-'));
    const ev = vevents.length;
    const nBirth = chars.reduce((n, c) => n + (c.oshi ?? []).filter((o) => o.birthday).length, 0);
    ok(birth.length === nBirth && text.includes('SUMMARY:クロミの誕生日\r\n') && text.includes('DTSTART;VALUE=DATE:20241031\r\nDTEND;VALUE=DATE:20241101\r\nRRULE:FREQ=YEARLY\r\n') && text.includes('DTSTART;VALUE=DATE:20240229\r\nDTEND;VALUE=DATE:20240301\r\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1\r\n'), `スマホのカレンダー：推しキャラの誕生日（${birth.length}件。2月29日生まれは2月の最後の日）`);
    const evSeasons = readJson('config/seasons.json').filter((s) => s.event);
    ok(season.length === evSeasons.length && evSeasons.every((s) => unfolded.includes(`UID:season-${s.slug}@nyuka-techo.com\r\n`) && unfolded.includes(`DTSTART;VALUE=DATE:2024${s.event.replace('-', '')}\r\n`)) && season.every((v) => v.includes('\r\nRRULE:FREQ=YEARLY\r\n') && /\r\nURL:\S+\/(calendar|halloween|christmas|oshougatsu|valentine|whiteday)\/\r\n/.test(v)), `スマホのカレンダー：季節のイベント（${season.length}件。毎年くり返す）`);
    const icsEsc = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,');
    const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    ok(
      kkIn.length > 0 &&
        kk.length === kkIn.length &&
        kkIn.every(({ c, e, uid }) => {
          const v = kk.find((x) => uidOf(x) === uid);
          return v && !v.includes('RRULE') && v.includes(`\r\nDTSTART;VALUE=DATE:${e.from.replace(/-/g, '')}\r\nDTEND;VALUE=DATE:${nextDay(e.to ?? e.from)}\r\n`) && v.includes(`\r\nSUMMARY:${icsEsc(`${c.name}：${kkShort(e.text)}`)}\r\n`) && v.includes(`\r\nDESCRIPTION:${icsEsc(e.text.endsWith('。') ? e.text : `${e.text}。`)}\r\n`) && v.includes(`\r\nURL:${settings.siteUrl.replace(/\/$/, '')}/${c.slug}/kaikata/#yotei\r\n`);
        }),
      `スマホのカレンダー：買い方メモの予定（${kk.length}件。1回だけ、to があれば to まで）`,
    );
    ok(kkOut.length > 0 && kkOut.every(({ uid }) => !unfolded.includes(`UID:${uid}@`)), `スマホのカレンダー：月までの予定と終わった予定（${kkOut.length}件）は入れない`);
    const fxNames = [...readJson('test/fixture-latest.json'), ...readJson('test/fixture-books.json').items].map((x) => String(x.name).slice(0, 12));
    const urls = [...text.matchAll(/^URL:(.+)$/gm)].map((m) => m[1].trim());
    ok(ev === birth.length + season.length + kk.length && ![...birth, ...season].some((v) => /円|発売|締切|予約/.test(v)) && !/rakuten|楽天/i.test(unfolded) && !fxNames.some((n) => n && unfolded.includes(n)) && urls.length === ev && urls.every((u) => u.startsWith(settings.siteUrl)), 'スマホのカレンダー：楽天のデータ（商品名・値段・発売日・リンク）を入れない');
    const { buildIcs, icsHead, icsVevent } = await import('./lib/ics.mjs');
    // 誕生日カレンダーの「わたしの推しの誕生日だけを、スマホのカレンダーに入れる」（#182）
    const bdHtml = bd.match(/<p class="bdi" hidden><button type="button">わたしの推しの誕生日だけを、スマホのカレンダーに入れる<\/button><\/p><script type="application\/json" id="bdics">(.*?)<\/script>/);
    ok(bdHtml && bd.split('class="bdi"').length === 2, '誕生日カレンダー：「わたしの推しの誕生日だけ」のボタンは hidden で1つ');
    const bdj = JSON.parse(bdHtml[1]);
    const rawBirth = text.split('BEGIN:VEVENT').slice(1).map((v) => `BEGIN:VEVENT${v.split('END:VEVENT')[0]}END:VEVENT`).filter((v) => v.includes('\r\nUID:birthday-'));
    const birthPaged = rawBirth.filter((v) => !v.replaceAll('\r\n ', '').includes(`\r\nURL:${settings.siteUrl.replace(/\/$/, '')}/tanjoubi/\r\n`));
    ok(bdj.e.length > 0 && bdj.e.map((x) => x.v).join('\r\n') === birthPaged.join('\r\n'), `誕生日カレンダー：材料の予定は oshi.ics の誕生日と同じ行（推しキャラのページがある${bdj.e.length}件）`);
    ok(bdj.e.every((x) => existsSync(`dist${x.p}index.html`) && x.v.replaceAll('\r\n ', '').includes(`\r\nURL:${settings.siteUrl.replace(/\/$/, '')}${x.p}\r\n`)), '誕生日カレンダー：材料の p は、その推しキャラのページ');
    ok(bdj.h === icsHead(`わたしの推しの誕生日（${settings.siteName}）`) && text.startsWith(`${icsHead(`推し活カレンダー（${settings.siteName}）`)}\r\nBEGIN:VEVENT\r\n`), '誕生日カレンダー：頭の行は oshi.ics と同じ形で、名前だけちがう');
    ok(!/rakuten|楽天|円/i.test(bdHtml[1]) && !readJson('test/fixture-latest.json').some((x) => bdHtml[1].includes(String(x.name).slice(0, 12))), '誕生日カレンダー：材料に楽天のデータ（商品名・値段・リンク）を入れない');
    const bdiJs = readFileSync('src/my.js', 'utf8').split("var bdi = document.querySelector('.bdi');")[1].split('// 推し×種類のしおり')[0];
    ok(bdiJs.includes("'oshi-tanjoubi.ics'") && !/setItem|save\(|fetch\(|XMLHttpRequest|sendBeacon/.test(bdiJs), '誕生日カレンダー：端末の中で .ics を作るだけ（保存しない・送らない）');
    // buildIcs は、頭の行・予定の行・終わりの行を CRLF でつないだもの
    const evs2 = [{ uid: 'a', mmdd: '02-29', summary: 'う'.repeat(40), url: settings.siteUrl }, { uid: 'b', from: '2026-12-30', summary: 'b', url: settings.siteUrl }];
    ok(buildIcs({ name: 'テスト', stamp: '20261023T000000Z', events: evs2 }) === [icsHead('テスト'), ...evs2.map((e) => icsVevent(e, '20261023T000000Z')), 'END:VCALENDAR', ''].join('\r\n'), 'スマホのカレンダー：分けた関数をつなぐと buildIcs と同じ');
    const long = buildIcs({ name: 'テスト', stamp: '20261023T000000Z', events: [{ uid: 'x', mmdd: '12-31', summary: 'あ'.repeat(40) + ',;\\', url: `${settings.siteUrl}tanjoubi/` }] });
    const unf = long.replaceAll('\r\n ', '');
    ok(long.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && unf.includes(`SUMMARY:${'あ'.repeat(40)}\\,\\;\\\\\r\n`) && unf.includes('DTEND;VALUE=DATE:20250101'), 'スマホのカレンダー：長い名前は字の途中で切らずに折り返す・記号を逃がす・年をまたぐ');
    const once = buildIcs({ name: 'テスト', stamp: '20261023T000000Z', events: [{ uid: 'a', from: '2026-12-31', summary: 'a', url: settings.siteUrl }, { uid: 'b', from: '2026-12-30', to: '2027-01-02', summary: 'b', description: 'せつめい', url: settings.siteUrl }] });
    ok(!once.includes('RRULE') && once.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n') && once.includes('DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20270103\r\n') && once.includes('DESCRIPTION:せつめい\r\n'), 'スマホのカレンダー：1回だけの予定（終わりは to か from の翌日）');
  }
  // 予算で選ぶ
  const yo = readFileSync('dist/chiikawa/yosan/index.html', 'utf8');
  ok(yo.includes('<title>安いちいかわグッズ・プレゼントを予算で選ぶ（1,000円以下・3,000円まで・5,000円まで）｜') && yo.includes('<h2>3,000円まで</h2>') && yo.includes('<h2>5,000円まで</h2>') && yo.includes('「送料込み」の印がない商品は、送料が別のことがあります'), '予算で選ぶ：値段で分けたページ');
  ok(readFileSync('dist/chiikawa/index.html', 'utf8').includes('<li><a href="/chiikawa/yosan/">予算で選ぶ</a></li>'), '予算で選ぶ：作品のページから行ける');
  // 送料込み・ラッピング対応の印と、しぼりこみ（ブラウザの中だけ。保存しない）
  ok(yo.includes('<button type="button" data-k="s" aria-pressed="false">送料込み</button>') && yo.includes('<button type="button" data-k="g" aria-pressed="false">ラッピング対応</button>') && yo.includes('<li class="fmax"><label>予算<input type="number"') && /<li data-p="\d+" data-f="[sgak -]+">/.test(yo) && yo.includes('<ul class="grid" data-n="20">'), '予算で選ぶ：送料込み・ラッピング対応・大人向け・子ども向け・金額でしぼりこめる');
  const fltJs = yo.match(/<script>\(function\(\)\{var r=document\.querySelector\('\.flt'\)[\s\S]*?<\/script>/)?.[0] ?? '';
  ok(yo.includes('<p class="asof fl-none" hidden>条件に合うグッズがありません</p>') && fltJs && !/localStorage|sessionStorage|document\.cookie|fetch/.test(fltJs), '予算で選ぶ：しぼりこみはどこにも保存しない');
  // わたしの推し・前に見てから（端末のブラウザの中だけ。サイトや楽天には送らない）
  const myJs = [...topHtml.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]).find((x) => x.includes('ot-my')) ?? '';
  ok(readFileSync('dist/chiikawa/hachiware/index.html', 'utf8').includes('<p class="myp"><button type="button" class="myb" data-p="/chiikawa/hachiware/" data-n="ハチワレ" aria-pressed="false" hidden>わたしの推し</button></p>'), 'わたしの推し：推しキャラのページにボタン（ブラウザの保存が使えるときだけ出す）');
  ok(topHtml.includes('<section class="my" id="my" hidden><h2>わたしの推し</h2></section>') && topHtml.indexOf('id="my"') < topHtml.indexOf('<section class="dks'), 'わたしの推し：トップの特集の目次のすぐ下（はじめは隠す）');
  ok(myJs && !/document\.cookie|sessionStorage|https?:/.test(myJs) && (myJs.match(/fetch\(/g) ?? []).length === 1 && myJs.includes('fetch(o.p)') && myJs.includes('/^\\/[a-z0-9-]+\\/[a-z0-9-]+\\/$/') && !/setItem\('(?!ot-)/.test(myJs), 'わたしの推し：保存は ot- で始まるものだけ、読みにいくのはこのサイトの推しキャラのページだけ');
  {
    const hw = readFileSync('dist/chiikawa/hachiware/index.html', 'utf8');
    ok(hw.includes('<ul class="grid" data-pool>') && /<li data-c="[a-z-]+"><a /.test(hw), '推し×種類のしおり：推しキャラのページの最初の一覧に種類の目印');
    const navs = html.map((f) => readFileSync(f, 'utf8').match(/<nav class="cats shiori" aria-label="種類">[\s\S]*?<\/nav>/)?.[0]).filter(Boolean);
    ok(navs.every((n) => n.includes('<li><a href="#" data-c="" aria-current="true">すべて</a></li>') && !/href="(?!#)/.test(n)), `推し×種類のしおり：種類は #種類 のリンクだけ（URL は増やさない）（${navs.length}ページ）`);
  }
  ok(readFileSync('dist/privacy/index.html', 'utf8').includes('<h2>端末に保存するもの</h2>') && readFileSync('dist/privacy/index.html', 'utf8').includes('サイトや楽天には送りません'), 'わたしの推し：プライバシーポリシーに、端末に保存するものを書く');
  ok(chiTop.includes('<span class="pk"><span class="s">送料込み</span><span class="g">ラッピング対応</span></span>') && !chiTop.includes('送料無料</span></span>'), '印：カードに「送料込み」「ラッピング対応」（「送料無料」とは書かない）');
  ok(xmas.includes('<button type="button" data-k="g" aria-pressed="false">ラッピング対応</button>') && !tc.includes('<div class="flt">'), 'プレゼントの季節（クリスマス）だけ、送料込み・ラッピング対応でしぼりこめる');
  // 並べかえ（ブラウザの中だけ。URL は増やさず、どこにも保存しない）
  {
    const nw = readFileSync('dist/chiikawa/new/index.html', 'utf8');
    const sortJs = nw.match(/<script>\(function\(\)\{var r=document\.querySelector\('\.srt'\)[\s\S]*?<\/script>/)?.[0] ?? '';
    ok(nw.includes('<div class="srt" hidden><span class="oc">並べかえ</span><ul><li><a href="#" data-s="" aria-current="true">新しい順</a></li><li><a href="#" data-s="low">安い順</a></li>') && /<ul class="grid" data-sort><li data-p="\d+" data-r="\d+">/.test(nw), '並べかえ：新着の一覧に、新しい順・安い順（値段とレビューの数の目印）');
    ok(sortJs && !/localStorage|sessionStorage|document\.cookie|fetch|location|history/.test(sortJs), '並べかえ：ブラウザの中だけ（URL を変えず、どこにも保存しない）');
    ok(['chiikawa/nuigurumi', 'chiikawa/christmas', 'chiikawa/eiga'].every((p) => readFileSync(`dist/${p}/index.html`, 'utf8').includes('<div class="srt" hidden>')) && !readFileSync('dist/chiikawa/yoyaku/index.html', 'utf8').includes('class="srt"'), '並べかえ：カテゴリ・季節の特集・話題の一覧にも（予約受付中は締切の順のまま）');
    ok(xmas.includes("document.addEventListener('ot-sort',f)"), '並べかえ：しぼりこみと一緒に使える（並べかえたあとに、しぼりこみをやり直す）');
  }
  // 予約受付中：締切は商品名からだけ。販売期間は別に。楽天ブックスの予約も
  const yy = readFileSync('dist/chiikawa/yoyaku/index.html', 'utf8');
  ok(yy.includes('<h2>楽天市場の予約</h2>') && yy.includes('<h2>楽天ブックスの予約（発売日の順）</h2>') && yy.includes('12/5発売・おもちゃ') && yy.includes('11月下旬発売・本') && !yy.includes('なんか小さくてかわいいやつ（9）'), '予約受付中：楽天ブックスで予約受付中のおもちゃ・カレンダーも並ぶ（本は入れない）');
  ok(yy.includes('販売期間 11/10 23:59まで') && !yy.includes('締切 11/10') && yy.includes('締切 11/30') && yy.indexOf('販売期間 11/10') < yy.indexOf('締切 11/30'), '予約受付中：販売期間の終わりは締切と書かず、締切・販売期間が近い順');
  ok(!yy.includes('<p class="lead">') && yy.includes('<p class="asof">締切は商品名に書いてあるもの、販売期間と発売日は楽天の情報です</p>'), '予約受付中：説明は見出しの下ではなく下に');
  ok(topHtml.includes('<h2>予約受付中のグッズ</h2>') && topHtml.includes('<a href="/chiikawa/yoyaku/">ちいかわの予約受付中</a>') && !topHtml.includes('予約の締切が近いもの'), '予約受付中：トップに全作品の棚');
  ok((topHtml.match(/<span class="nm">ちいかわ ぬいぐるみ ハチワレ（予約）<\/span>/g) ?? []).length === 1, '予約受付中：トップの「もうすぐ発売」と同じものを2回出さない');
  // わたしの推しの予約帳（#80）：推しキャラのページの「<呼び方>の予約受付中」の棚と、全作品の /yoyaku/
  {
    const gojo = readFileSync('dist/jujutsu/gojo/index.html', 'utf8');
    const shelf = gojo.match(/<section class="shelf yk" id="yoyaku">[\s\S]*?<\/section>/)?.[0] ?? '';
    const yp = readFileSync('dist/yoyaku/index.html', 'utf8');
    const ym = yp.slice(yp.indexOf('<main'), yp.indexOf('</main>'));
    const textOf = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
    ok(shelf.includes('<h2>五条悟の予約受付中</h2>') && gojo.indexOf('<ul class="grid" data-pool>') < gojo.indexOf('<section class="shelf yk" id="yoyaku">') && (shelf.match(/<li /g) ?? []).length === 4, '予約帳：予約のある推しのページに、最初の並びのすぐあとの棚');
    ok(['chiikawa/hachiware', 'sanrio/hellokitty'].every((x) => !readFileSync(`dist/${x}/index.html`, 'utf8').includes('class="shelf yk"')), '予約帳：予約が4件より少ない推しには棚を出さない');
    const at = (w) => shelf.indexOf(w);
    ok(at('缶バッジ 11月20日発売') < at('マグカップ 11月下旬発売') && at('マグカップ 11月下旬発売') < at('アクリルスタンド 12月10日発売') && at('アクリルスタンド 12月10日発売') < at('ポーチ 予約受付中') && at('缶バッジ') > 0, '予約帳：発売の順（日がわかるもの → その月の月までのもの → 発売の時期がわからないもの）で、販売期間の終わりで並べていない');
    const heads = [...ym.replace(/<nav class="tsugi2"[\s\S]*?<\/nav>/, '').matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
    ok(!ym.includes('ちいかわ ぬいぐるみ 12月下旬発送') && readFileSync('dist/chiikawa/yoyaku/index.html', 'utf8').includes('ちいかわ ぬいぐるみ 12月下旬発送'), '予約帳：発売の時期に使うのは「発売」と書いてあるものだけ（「12月下旬発送」は月に分けない）');
    ok(ym.includes('<h1 class="tape">推しグッズの予約帳</h1>') && heads.join('・') === '11月発売・12月発売', `予約帳：/yoyaku/ は発売の月ごとの見出し（${heads.join('・')}）`);
    const nov = ym.match(/<h2>11月発売<\/h2><ul class="grid">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    const lis = [...nov.matchAll(/<li [^>]*>/g)].map((m) => m[0]);
    const firstPlain = lis.findIndex((l) => !l.includes('data-o='));
    ok(lis.length && lis[0].includes('data-o="/jujutsu/gojo/"') && (firstPlain < 0 || lis.slice(firstPlain).every((l) => !l.includes('data-o='))), '予約帳：月の中では推しキャラに当たるものが先・カードに推しキャラのページの場所');
    ok(ym.includes('<div class="flt ykf" hidden><p class="oc">しぼりこむ</p><ul class="chips"><li><button type="button" aria-pressed="false">わたしの推しだけ</button></li><li hidden><button type="button" aria-pressed="false">予約したものだけ</button></li></ul></div>'), '予約帳：「わたしの推しだけ」「予約したものだけ」はしぼりこみと同じチェック欄で、はじめは隠す（わたしの推しがいる・予約したものがこのページにある端末だけ出す）');
    const myJsYk = readFileSync('src/my.js', 'utf8');
    const ykfJs = myJsYk.slice(myJsYk.indexOf("document.querySelector('.ykf')"), myJsYk.indexOf("document.querySelector('.hbf')"));
    ok(ykfJs.includes("'えらんだ条件に合う予約受付中のグッズは、このページにはありません'") && ykfJs.includes('yHas(') && !ykfJs.includes('setItem') && !ykfJs.includes('fetch('), '予約帳：「予約したものだけ」は src/my.js が ot-yoyaku を読むだけでしぼり、押したかどうかは保存しない');
    const links = [...(shelf + ym).matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('/') && !u.startsWith('https://hb.afl.rakuten.co.jp/'));
    ok(links.length === 0, `予約帳：棚と予約帳に楽天以外へのリンクがない${links.length ? `（${links.slice(0, 2).join('、')}）` : ''}`);
    ok(!/\d+\s*件/.test(textOf((shelf + ym).replace(/<span class="rv">[^<]*<\/span>/g, ''))), '予約帳：件数が出ていない（カードのレビューの数はのぞく）');
    const own = [...(shelf + ym).matchAll(/<(h2|p)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => textOf(m[2])).join(' ');
    ok(!/締切|残りわずか|今だけ|お早めに/.test(own), '予約帳：見出しと説明に「締切」「残りわずか」「今だけ」「お早めに」を書かない');
    const cards = [...(shelf + ym).matchAll(/<li [^>]*>[\s\S]*?<\/li>/g)].map((m) => m[0]).filter((c) => !c.startsWith('<li hidden><button')); // しぼりこみのチップはのぞく
    ok(cards.length > 0 && cards.every((c) => /^<li [^>]*data-y="[^"]+" data-yd="(\d{4}-\d\d(-\d\d)?)?"/.test(c) && c.includes('</a><button type="button" class="ykb" aria-pressed="false" hidden>予約した</button></li>')), '予約帳：予約受付中のカードに「予約した」のチェック（リンクの外。動くときだけ出す）');
    const myJs = readFileSync('src/my.js', 'utf8');
    ok(myJs.includes("o.p + '#yoyaku'") && myJs.includes("'（予約したものあり）'") && myJs.includes("'（発売の順）'") && (myJs.match(/S\.setItem\('ot-yoyaku'/g) ?? []).length === 1 && (gojo.match(/ id="yoyaku"/g) ?? []).length === 1, 'トップのわたしの推し：予約の棚がある推しは棚の下に #yoyaku への1行（ot-yoyaku は読むだけ。id はページに1つ）');
    ok(myJs.includes("S.setItem('ot-yoyaku'") && !/fetch\([^o]/.test(myJs) && myJs.includes('5184e6') && readFileSync('dist/privacy/index.html', 'utf8').includes('ot-yoyaku'), '予約帳：「予約した」は端末の ot-yoyaku だけに残し（60日で消す）、プライバシーポリシーに1行');
    ok(topHtml.includes('<a href="/yoyaku/">推しグッズの予約帳（発売の月ごと）</a>') && readFileSync('dist/chiikawa/yoyaku/index.html', 'utf8').includes('<a href="/yoyaku/">全作品の予約帳（発売の月ごと）</a>'), '予約帳：トップの予約受付中の棚の下と、作品の予約受付中のいちばん下から /yoyaku/ へ');
  }
  // コラボグッズ（#82）：作品のトップの棚と、全作品の /collab/
  {
    const ck = readFileSync('dist/chiikawa/index.html', 'utf8');
    const shelf = ck.match(/<section data-s="collab">[\s\S]*?<\/section>/)?.[0] ?? '';
    const names = [...shelf.matchAll(/<span class="nm">([^<]*)<\/span>/g)].map((m) => m[1]);
    ok(shelf.includes('<h2>ちいかわのコラボグッズ</h2>') && names.length === 5 && names[0].includes('テストアパレル') && names[4].includes('テストシューズ') && !names.some((n) => n.includes('70×100cm')), `コラボ：作品のトップに見つけた日の新しい順の棚（サイズの×は入れない）（${names.length}件）`);
    ok(ck.indexOf('data-s="yoyaku"') < ck.indexOf('data-s="collab"') && shelf.includes('<p class="more"><a href="/collab/#chiikawa">'), 'コラボ：棚は予約受付中のあと、下に /collab/#作品 への1行');
    ok(!readFileSync('dist/sanrio/index.html', 'utf8').includes('data-s="collab"') && !readFileSync('dist/chiikawa/hachiware/index.html', 'utf8').includes('data-s="collab"'), 'コラボ：4件より少ない作品と推しキャラのページには棚を出さない');
    const cp = readFileSync('dist/collab/index.html', 'utf8');
    const cm = cp.slice(cp.indexOf('<main'), cp.indexOf('</main>'));
    const heads = [...cm.matchAll(/<section id="([a-z0-9-]+)" data-mywork><h2>([^<]+)<\/h2>/g)].map((m) => `${m[1]}:${m[2]}`);
    ok(cm.includes('<h1 class="tape">キャラクターのコラボグッズの新着</h1>') && heads.join('・') === 'chiikawa:ちいかわ・sanrio:サンリオ' && !/<h2 id=/.test(cm), `コラボ：/collab/ は作品ごとの見出し（id は作品の slug）（${heads.join('・')}）`);
    const clinks = [...cm.matchAll(/<a href="\/([a-z0-9-]+)\/">[^<]*のグッズをもっと見る<\/a>/g)].map((m) => m[1]);
    ok(heads.length >= 2 && heads.map((h) => h.split(':')[0]).join() === clinks.join() && cp.includes("querySelectorAll('section[data-mywork]')"), `コラボ：/collab/ の作品ごとの section に作品の id と data-mywork（わたしの推しの作品を上へ動かす印。HTML の順はそのまま・${heads.length}作品）`);
    ok(topHtml.indexOf('<h2>予約受付中のグッズ</h2>') < topHtml.indexOf('<a href="/collab/">') && topHtml.includes('<a href="/collab/">'), 'コラボ：トップの予約受付中の棚のあとに /collab/ への1行');
    const links = [...(shelf + cm).matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('/') && !u.startsWith('https://hb.afl.rakuten.co.jp/'));
    ok(links.length === 0, 'コラボ：棚と /collab/ に楽天以外へのリンクがない');
    const textOf = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<span class="rv">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ');
    ok(!/\d+\s*件/.test(textOf(shelf + cm)), 'コラボ：件数が出ていない');
    ok(!readFileSync('dist/sitemap.xml', 'utf8').includes('/collab/') && /<meta name="robots" content="noindex/.test(cp), 'コラボ：/collab/ は検索に出さない（サイトマップに入れない）');

  }
}
// YouTube API サービスの決まり：取った情報をファイルに残さない（III.E.4）・ロゴ（III.F.2）・利用規約（III.A.1）
{
  const k = readFileSync('dist/koushiki/index.html', 'utf8');
  ok(k.includes('<!--yt:chiikawa-->') && k.includes('<!--yt:sanrio-->'), 'YouTube：公式の最新情報には、動画を入れる目印だけがある');
  const ytData = html.filter((f) => /i\.ytimg\.com|youtube\.com\/watch|<ul class="vids">/.test(readFileSync(f, 'utf8')));
  ok(ytData.length === 0, `YouTube：作ったページのファイルに動画の情報が入っていない${ytData.length ? `（${ytData.slice(0, 2).join('、')}）` : ''}`);
  ok(!files.some((f) => /youtube\.json$/.test(f)) && !(existsSync('data') && readdirSync('data').includes('youtube.json')) && readFileSync('.gitignore', 'utf8').split('\n').includes('data/'), 'YouTube：動画の情報を data/ に残さない');
  ok(files.includes(join('dist', 'youtube-logo.svg')) && readFileSync('dist/youtube-logo.svg').equals(readFileSync('src/brand/youtube-logo.svg')) && readFileSync('src/brand/youtube-logo.svg', 'utf8').includes('fill="#FF0000"'), 'YouTube：公式のロゴを1バイトも変えずに置いている');
  const t = readFileSync('dist/terms/index.html', 'utf8');
  ok(t.includes('<a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 利用規約</a>に同意したことになります') && t.includes('この利用規約と<a href="/privacy/">プライバシーポリシー</a>に同意したことになります'), 'YouTube：利用規約に「YouTube 利用規約に同意したことになる」');
  const pv = readFileSync('dist/privacy/index.html', 'utf8');
  ok(pv.includes('YouTube API サービス') && pv.includes('https://policies.google.com/privacy') && pv.includes('保存しません'), 'YouTube：プライバシーポリシーに YouTube API サービスと Google のプライバシーポリシー');
}

// 運営者情報とお問い合わせ（2026-10-31 連絡 C-020）：全サイト共通の Google フォーム。サイト名が入った事前入力の URL をそのまま使う
if (settings.contact) {
  ok(/^https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform\?usp=pp_url&entry\.\d+=/.test(settings.contact) && decodeURIComponent(settings.contact.split('=').pop()) === settings.siteName, 'お問い合わせ：フォームの URL にサイト名が入っている（短縮していない）');
  const ct = readFileSync('dist/contact/index.html', 'utf8');
  const contactHref = settings.contact.replaceAll('&', '&amp;');
  ok(ct.includes(`<a href="${contactHref}" target="_blank" rel="noopener">`) && ct.includes('<a href="/privacy/">プライバシーポリシー</a>') && !ct.includes('https://hb.afl.rakuten.co.jp/hgc/'), 'お問い合わせ：/contact/ にフォームとプライバシーポリシーへのリンクがあり、楽天の商品がない');
  ok(ct.includes('<meta name="robots" content="noindex,follow">') || process.env.SITE_MODE !== 'production', 'お問い合わせ：/contact/ は検索に出さない');
  const about = readFileSync('dist/about/index.html', 'utf8');
  ok(about.includes('<h2>運営者</h2>') && about.includes('個人で運営しています') && about.includes('<h2>中身の作り方</h2>') && about.includes('<a href="/contact/">お問い合わせ</a>'), 'お問い合わせ：このサイトについてに運営者・中身の作り方・お問い合わせ');
  const pvc = readFileSync('dist/privacy/index.html', 'utf8');
  ok(pvc.includes('Google フォーム') && pvc.includes('返事をすることと、サイトの内容を直すことだけに使います') && !pvc.includes('お問い合わせフォームがなく'), 'お問い合わせ：プライバシーポリシーに受け取るものと使いみち');
  const noFooter = html.filter((f) => !f.endsWith('404.html') && !readFileSync(f, 'utf8').includes('<a href="/contact/">お問い合わせ</a>'));
  ok(noFooter.length === 0, `お問い合わせ：どのページのフッターからもたどれる${noFooter.length ? `（${noFooter.slice(0, 2).join('、')}）` : ''}`);
  const formElsewhere = html.filter((f) => !/dist\/(contact|about)\/index\.html$/.test(f.split('\\').join('/')) && readFileSync(f, 'utf8').includes('docs.google.com/forms'));
  ok(formElsewhere.length === 0, `お問い合わせ：フォームへのリンクは /contact/ と このサイトについて だけ${formElsewhere.length ? `（${formElsewhere.slice(0, 2).join('、')}）` : ''}`);
}

// サイト作りの原則（2026-10-22）：左はしの色の帯・丸いバッジ・えらんだものだけ色をぬる切りかえを使わない
{
  const styles = html.map((f) => (readFileSync(f, 'utf8').match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '')).join('');
  ok(!/border-left:\s*([3-9]|\d{2,})px/.test(styles), 'デザイン：枠やボタンの左はしに色の太い帯をつけない');
  ok(!/border-radius:\s*999px/.test(styles), 'デザイン：小さな丸いバッジを使わない');
  ok(!/aria-pressed=true\]\{[^}]*background:(?!none)/.test(styles), 'デザイン：しぼりこみは押したものだけ色をぬらない（チェック欄）');
  ok(!/(:checked\+span|aria-pressed=true\])\{[^}]*(font-weight|padding)/.test(styles), 'デザイン：えらび直しても、となりの文字の位置がずれない（えらんだものだけ太字や余白を変えない）');
}

// サイトの中のリンクが、すべて実在するページを指しているか
const broken = new Set();
for (const f of html) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/href="(\/[^"#?]*)[^"]*"/g)) {
    const p = m[1];
    const target = p.endsWith('/') ? join('dist', p, 'index.html') : join('dist', p);
    if (!files.includes(target)) broken.add(`${f} → ${p}`);
  }
}
ok(broken.size === 0, `サイト内のリンク切れがない${broken.size ? `（${[...broken].slice(0, 5).join('、')}）` : ''}`);

// つぎに見る（行き止まりのページの終わりの道しるべ。docs/shikumi.md の「つぎに見る」）
{
  const WHY = ['このページに多い推しキャラ', '同じ作品のコラボ', '同じ作品のほかの推しキャラ', '発売前のもの', '読みもの', '同じテーマの読みもの', 'この記事に出てくる作品', '推し活カレンダー', 'コラボグッズ', '誕生日の飾り', '推しキャラの誕生日', '前の月のまとめ', '次の月のまとめ'];
  const pathOf = (f) => `/${f.slice('dist/'.length).replace(/index\.html$/, '')}`;
  const navOf = (s) => s.match(/<nav class="tsugi2" aria-label="つぎに見る"><h2>つぎに見る<\/h2><ul>(.*?)<\/ul><\/nav>/)?.[1] ?? null;
  const bad = [];
  for (const f of html) {
    const s = readFileSync(f, 'utf8');
    const n = (s.match(/class="tsugi2"/g) ?? []).length;
    if (!n) continue;
    const nav = navOf(s);
    const rows = nav ? [...nav.matchAll(/<li><span>([^<]*)<\/span>(.*?)<\/li>/g)] : [];
    const hrefs = rows.flatMap((r) => [...r[2].matchAll(/<a href="([^"]+)">/g)].map((m) => m[1]));
    if (
      n > 1 ||
      !nav ||
      !rows.length ||
      rows.length > 4 ||
      rows.length !== (nav.match(/<li>/g) ?? []).length ||
      rows.some((r) => !WHY.includes(r[1]) || !/^<a /.test(r[2]) || (r[2].match(/<a /g) ?? []).length > 3 || (r[2].match(/<a /g) ?? []).length - 1 !== (r[2].match(/<\/a>　<a /g) ?? []).length) ||
      hrefs.some((h) => !h.startsWith('/') || h.split('#')[0] === pathOf(f)) ||
      /人気|おすすめ|今だけ|件/.test(nav) ||
      s.includes('<!--tsugi-->')
    )
      bad.push(f);
  }
  ok(bad.length === 0, `つぎに見る：1ページに1つ・4行まで・1行にリンク3つまで（全角の空白で区切る）・決めた理由の文だけ・サイトの中で自分のページでない${bad.length ? `（${bad.slice(0, 3).join('、')}）` : ''}`);
  const has = (p) => readFileSync(`dist/${p}index.html`, 'utf8').includes('class="tsugi2"');
  ok(['chiikawa/keyholder/', 'chiikawa/hatsubai/', 'chiikawa/christmas/', 'chiikawa/new/', 'yoyaku/'].every(has), 'つぎに見る：作品の一覧（カテゴリ・発売日カレンダー・季節・新着）と予約帳に出る');
  ok(['chiikawa/gotouchi/', 'sanrio/gotouchi/kitty/', 'chiikawa/kaikata/', 'koushiki/', 'chiikawa/', '', 'anime/'].every((p) => !has(p)), 'つぎに見る：ご当地の一覧・買い方メモ・公式・作品のトップ・トップ・コーナーのトップには出さない');
  const kh = readFileSync('dist/chiikawa/keyholder/index.html', 'utf8');
  ok(/<li><span>読みもの<\/span>(?:<a href="\/yomimono\/(?:itabag|kazari|saidan)\/">[^<]+<\/a>　?)+<\/li>/.test(navOf(kh)), 'つぎに見る：カテゴリの一覧の読みものは、そのカテゴリを cats に持つ記事');
  const main = (s) => s.slice(s.indexOf('<main'), s.indexOf('</main>'));
  ok(/<\/nav><p class="asof end">[^<]*時点の価格<\/p>\s*$/.test(main(kh)), 'つぎに見る：本文のいちばん最後で、時点の価格の行はその下のまま');
  const hw = readFileSync('dist/chiikawa/hachiware/index.html', 'utf8');
  ok(has('chiikawa/hachiware/') && hw.indexOf('のグッズの新着へ</a></p>') < hw.indexOf('class="tsugi2"') && /<\/nav><\/div><div class="side" data-stick>/.test(hw) && navOf(hw).split('<li>').length - 1 <= 2, 'つぎに見る：推しキャラのページは本文（.flow）の最後（入荷ビンゴより上）に2行まで');
  const pg = readFileSync('dist/yomimono/pc-game/index.html', 'utf8');
  ok(pg.indexOf('この記事を書くときに調べた資料') < pg.indexOf('class="tsugi2"') && navOf(pg).includes('<span>同じテーマの読みもの</span>') && navOf(pg).includes('<span>この記事に出てくる作品</span><a href="/minecraft/">マインクラフトのグッズの新着</a>'), 'つぎに見る：読みものの記事は、調べた資料の行のあとに同じテーマの読みものと出てくる作品');
  // 推しの誕生日と祭壇の飾り方（#128）：/tanjoubi/ ⇄ 記事の "tanjoubi": true
  if (existsSync('dist/tanjoubi/index.html') && existsSync('dist/yomimono/saidan/index.html')) {
    const tj = navOf(readFileSync('dist/tanjoubi/index.html', 'utf8')) ?? '';
    const sd = navOf(readFileSync('dist/yomimono/saidan/index.html', 'utf8')) ?? '';
    ok(tj.includes('<li><span>誕生日の飾り</span><a href="/yomimono/saidan/">') && sd.includes('<li><span>推しキャラの誕生日</span><a href="/tanjoubi/">推しキャラの誕生日カレンダー</a></li>'), 'つぎに見る：/tanjoubi/ と祭壇の飾り方の記事は、おたがいへの行がある');
  }
  // コラボグッズと推し活カレンダー（#162）：つぎに見るは本文の最後（時点の行の上）。行き先はできたページだけ
  for (const [p, want] of [
    ['collab/', [['推し活カレンダー', '/calendar/'], ['発売前のもの', '/yoyaku/']]],
    ['calendar/', [['コラボグッズ', '/collab/'], ['推しキャラの誕生日', '/tanjoubi/'], ['発売前のもの', '/yoyaku/']]],
  ]) {
    if (!existsSync(`dist/${p}index.html`)) continue;
    const h = readFileSync(`dist/${p}index.html`, 'utf8');
    const nv = navOf(h) ?? '';
    const exp = want.filter(([, to]) => existsSync(`dist${to}index.html`)).map(([w, to]) => `<li><span>${w}</span><a href="${to}">`);
    ok(exp.length > 0 && nv.split('<li>').length - 1 === exp.length && exp.every((x) => nv.includes(x)) && /<\/nav>(?:<p class="asof end">[^<]*<\/p>)?\s*<\/main>/.test(h), `つぎに見る：/${p} の最後に決めた行（${want.map((x) => x[0]).join('・')}）`);
  }
  // 見本データ（10月18日）ではハローキティの誕生日（11月1日）が30日以内：読みものの1本目は祭壇の飾り方
  if (process.env.DATA_LATEST && existsSync('dist/sanrio/hellokitty/index.html')) {
    ok(/<li><span>読みもの<\/span><a href="\/yomimono\/saidan\/">/.test(navOf(readFileSync('dist/sanrio/hellokitty/index.html', 'utf8')) ?? ''), 'つぎに見る：誕生日が30日以内の推しキャラのページは、読みものの1本目が祭壇の飾り方');
  }
  const yomiNo = readdirSync('dist/yomimono', { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`dist/yomimono/${d.name}/index.html`) && d.name !== 'img').map((d) => d.name).filter((d) => !has(`yomimono/${d}/`));
  ok(yomiNo.length === 0, `つぎに見る：読みものの記事はどれも最後に次の道がある${yomiNo.length ? `（${yomiNo.join('、')}）` : ''}`);
  const yomiCfg = readJson('config/yomimono.json');
  const gameOnly = yomiCfg.filter((a) => a.corner).map((a) => `/yomimono/${a.slug}/`);
  const leak = html.filter((f) => {
    const s = readFileSync(f, 'utf8');
    const nav = navOf(s);
    const slug = pathOf(f).split('/')[1];
    if (!nav || !gameOnly.some((h) => nav.includes(`href="${h}"`))) return false;
    // 読みものの記事は、同じ corner の記事のページだけ
    if (pathOf(f).startsWith('/yomimono/')) return !yomiCfg.some((a) => a.corner && `/yomimono/${a.slug}/` === pathOf(f));
    return !chars.some((c) => c.slug === slug && c.corner === 'game');
  });
  ok(leak.length === 0, `つぎに見る：ゲームの記事は、ゲームのコーナーの作品と、同じコーナーの記事のページにだけ出す${leak.length ? `（${leak.slice(0, 3).join('、')}）` : ''}`);
  const css = readFileSync('src/themes/a-techo.css', 'utf8');
  ok(/@media \(min-width:900px\)\{\.tsugi2 ul\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(css) && !/\.tsugi2[^{]*\{[^}]*border-left/.test(css), 'つぎに見る：パソコン（900px 以上）は2列・左はしの帯なし');
}

// サイトマップのURLがすべて実在するか
const site = settings.siteUrl.replace(/\/$/, '');
const locs = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const missing = locs.filter((u) => {
  const p = u.replace(site, '');
  return !files.includes(p.endsWith('/') ? join('dist', p, 'index.html') : join('dist', p));
});
ok(locs.length > 0 && missing.length === 0, `サイトマップのURLがすべてある（${locs.length}件）`);
ok(!locs.some((u) => u.includes('/search/')), '検索のページはサイトマップに入れない');
ok(readFileSync('dist/search/index.html', 'utf8').includes('noindex'), '検索のページは検索エンジンに載せない');

// 価格の時刻は、ページのいちばん下に1行だけ
{
  const bad = html.filter((f) => {
    const s = readFileSync(f, 'utf8');
    const main = s.slice(s.indexOf('<main'), s.indexOf('</main>'));
    const n = (main.match(/時点の価格<\/p>/g) ?? []).length;
    return n > 1 || (n === 1 && !/<p class="asof end">[^<]*時点の価格<\/p>\s*$/.test(main));
  });
  ok(bad.length === 0, `価格の時刻はページのいちばん下に1行${bad.length ? `（${bad.slice(0, 3).join('、')}）` : ''}`);
}

// タイトルの重複がないか
const titles = html.map((f) => readFileSync(f, 'utf8').match(/<title>([^<]+)<\/title>/)?.[1]);
ok(new Set(titles).size === titles.length, 'ページのタイトルが重複していない');

const top = readFileSync('dist/index.html', 'utf8');
if (process.env.SITE_MODE === 'production') {
  ok(!top.includes('noindex'), '本番は検索に載る設定');
  ok(top.includes('<link rel="canonical" href="https://nyuka-techo.com/">'), '本番は正規URL（canonical）が nyuka-techo.com');
  ok(top.includes('<meta name="robots" content="max-image-preview:large">'), '本番の検索に出すページは、大きい画像のプレビューを許す（max-image-preview:large）');
  ok(readFileSync('dist/robots.txt', 'utf8').includes('Sitemap: https://nyuka-techo.com/sitemap.xml'), 'robots.txt にサイトマップの場所がある');
  ok(readFileSync('dist/robots.txt', 'utf8').includes('Disallow: /search/'), 'robots.txt で検索の結果を回らないようにしている');
  if (settings.indexNowKey) ok(files.includes(join('dist', `${settings.indexNowKey}.txt`)), 'IndexNow のキーのファイルがある');
  // 商品が少ないページ（noindex,follow）はサイトマップに入れない
  const thin = html.filter((f) => readFileSync(f, 'utf8').includes('<meta name="robots" content="noindex,follow">'));
  ok(thin.every((f) => !locs.includes(`${site}/${f.replace(/^dist\//, '').replace(/index\.html$/, '')}`)), `本番：商品が少ないページはサイトマップに入れない（${thin.length}ページ）`);
  // 検索に出す商品の一覧は、コーナーのトップ・ご当地・福袋・発売日カレンダーだけ（2026-11-10 しょーくん A）
  const listOut = locs.filter((u) => /^https:\/\/nyuka-techo\.com\/[^/]+\/(?:yosan|otona|kids|ranking|nesage|yoyaku|new|sainyuka)\/$/.test(u));
  ok(listOut.length === 0, `本番：予算・大人向け・子ども向け・ランキング・値下がり・予約・新着・再入荷の一覧はサイトマップに入れない（入っていたもの：${listOut.slice(0, 3).join(' ') || 'なし'}）`);
  const oshiOut = liveWorks.flatMap((c) => (c.oshi || []).map((o) => `${site}/${c.slug}/${o.slug}/`)).filter((u) => locs.includes(u));
  ok(oshiOut.length === 0, `本番：推しキャラのページはサイトマップに入れない（入っていたもの：${oshiOut.slice(0, 3).join(' ') || 'なし'}）`);
  const yosanFile = liveWorks.map((c) => `dist/${c.slug}/yosan/index.html`).find((f) => existsSync(f));
  ok(!yosanFile || readFileSync(yosanFile, 'utf8').includes('<meta name="robots" content="noindex,follow">'), '本番：予算のページは noindex,follow（ページは見られる）');
  ok(locs.includes(`${site}/gotouchi/`) && liveWorks.every((c) => locs.includes(`${site}/${c.slug}/`)), '本番：ご当地のまとめと作品のトップはサイトマップに入る');
  // 期間外の季節の特集（次は◯月◯日から）は検索に出さない
  const later = html.filter((f) => readFileSync(f, 'utf8').includes('<p class="next">次は'));
  ok(later.every((f) => thin.includes(f)), `本番：期間外の季節の特集は検索に出さない（${later.length}ページ）`);
} else {
  ok(top.includes('noindex'), 'プレビューは検索に載らない設定');
}

// 発売日カレンダー（見本データのときだけ中身まで見る）
if (process.env.DATA_BOOKS) {
  const cal = readFileSync('dist/chiikawa/hatsubai/index.html', 'utf8');
  ok(cal.includes('<h2>2026年10月</h2>') && cal.includes('<h2>2026年11月</h2>') && cal.includes('<h2>最近発売したもの</h2>'), '発売日カレンダー：月ごと・最近発売に分ける');
  ok(cal.includes('11/20発売・本') && cal.includes('楽天ブックスで見る'), '発売日カレンダー：発売日と楽天ブックスへのリンク');
  ok(cal.includes('<title>ちいかわの新作グッズ発売予定・発売日カレンダー（2026年10月・11月）｜'), '発売日カレンダー：名前に「新作」と年月');
  const hbfDiv = '<div class="flt hbf" hidden><p class="oc">しぼりこむ</p><ul class="chips"><li><button type="button" aria-pressed="false">わたしの推しだけ</button></li><li hidden><button type="button" aria-pressed="false">予約したものだけ</button></li></ul></div>';
  const calCards = [...cal.matchAll(/<li [^>]*>/g)].map((m) => m[0]).filter((l) => l.includes('data-o='));
  ok((cal.match(/class="flt hbf"/g) ?? []).length === 1 && cal.indexOf(hbfDiv) >= 0 && cal.indexOf(hbfDiv) < cal.indexOf('<h2>2026年10月</h2>'), '発売日カレンダー：「わたしの推しだけ」は最初の月の見出しの上に、隠したしぼりこみのチェック欄で');
  ok(calCards.length > 0 && calCards.every((l) => /data-o="(\/chiikawa\/[a-z0-9-]+\/ ?)+"/.test(l)), '発売日カレンダー：推しキャラに当たるカードに、同じ作品の推しキャラのページの場所（data-o）');
  // 「予約した」（#164）：予約帳にある本（予約受付中）のカードにだけ、/yoyaku/ と同じ data-y と「予約した」。ないカードには付けない
  const ykBtn = '</a><button type="button" class="ykb" aria-pressed="false" hidden>予約した</button></li>';
  const ykCardsOf = (html) => [...html.matchAll(/<li(?: [^>]*)?>[\s\S]*?<\/li>/g)].map((m) => m[0]).filter((c) => c.includes('<a href='));
  const ykCheck = (html, where, prefix) => {
    const cards = ykCardsOf(html);
    const withY = cards.filter((c) => /^<li [^>]*data-y="/.test(c));
    ok(withY.length > 0 && withY.every((c) => new RegExp(`^<li [^>]*data-y="${prefix}[^"]+" data-yd="(\\d{4}-\\d\\d(-\\d\\d)?)?"`).test(c) && c.endsWith(ykBtn)), `${where}：予約受付中のカードに「予約した」（/yoyaku/ と同じ data-y の形）`);
    ok(cards.filter((c) => !/^<li [^>]*data-y="/.test(c)).every((c) => !c.includes('class="ykb"')), `${where}：予約帳にないカードには「予約した」を付けない`);
    return withY.map((c) => c.match(/data-y="([^"]+)"/)[1]);
  };
  const calY = ykCheck(cal, '発売日カレンダー', 'b:');
  ok(ykCardsOf(cal).some((c) => !c.includes('data-y=')), '発売日カレンダー：予約受付中でない本のカードもある（見本データ）');
  if (existsSync('dist/yoyaku/index.html')) {
    const ymAll = readFileSync('dist/yoyaku/index.html', 'utf8');
    ok(calY.every((y) => ymAll.includes(`data-y="${y}"`)), '発売日カレンダー：「予約した」の id は /yoyaku/ の同じ商品のカードと同じ');
  }
  if (existsSync('dist/chiikawa/yoyaku/index.html')) ykCheck(readFileSync('dist/chiikawa/yoyaku/index.html', 'utf8'), '作品の予約受付中', '[mb]:');
  // 「予約した」（#176）：トップと作品のトップの「予約受付中」の棚も、予約帳にあるカードにだけ同じ data-y と「予約した」。ほかの棚（もうすぐ発売・新着・コラボ）には付けない
  const ykShelfOf = (html, h2) => { const m = html.match(new RegExp(`<section(?: data-s="[a-z]+")?><h2>${h2}</h2>`)); const at = m ? m.index : -1; return at < 0 ? '' : html.slice(at, html.indexOf('</section>', at)); };
  const ymAll176 = existsSync('dist/yoyaku/index.html') ? readFileSync('dist/yoyaku/index.html', 'utf8') : '';
  for (const [file, h2, where] of [['dist/index.html', '予約受付中のグッズ', 'トップの予約受付中'], ['dist/chiikawa/index.html', '予約受付中', '作品のトップの予約受付中']]) {
    const html = readFileSync(file, 'utf8');
    const shelf = ykShelfOf(html, h2);
    ok(shelf !== '', `${where}：見本データで棚がある`);
    const ys = ykCheck(shelf, where, '[mb]:');
    ok((html.match(/class="ykb"/g) ?? []).length === ys.length, `${where}：「予約した」はこの棚のカードだけ（ほかの棚には付けない）`);
    ok(!ymAll176 || ys.every((y) => ymAll176.includes(`data-y="${y}"`) || y.startsWith('m:')), `${where}：本の「予約した」の id は /yoyaku/ の同じ本のカードと同じ`);
  }
  const myJsHb = readFileSync('src/my.js', 'utf8');
  ok(myJsHb.includes("document.querySelector('.hbf')") && !/setItem\([^)]*hb/.test(myJsHb), '発売日カレンダー：「わたしの推しだけ」は src/my.js が動かし、押したかどうかは保存しない');
  // 「予約したものだけ」（#168）：はじめは隠した li。残らないときの1行は /yoyaku/ と同じ文で、隠しておく。ot-yoyaku は読むだけで、押したかどうかは保存しない
  const hbNone = '<p class="asof hb-none" hidden>えらんだ条件に合う予約受付中のグッズは、このページにはありません</p>';
  ok((cal.match(/class="asof hb-none"/g) ?? []).length === 1 && cal.indexOf(hbNone) > cal.lastIndexOf('<h2>最近発売したもの</h2>'), '発売日カレンダー：残らないときの1行は、はじめは隠して月の節のあとに');
  const hbfJs = myJsHb.slice(myJsHb.indexOf("document.querySelector('.hbf')"), myJsHb.indexOf("document.getElementById('my')"));
  ok(hbfJs.includes('yHas(') && hbfJs.includes("document.querySelector('.hb-none')") && !hbfJs.includes('setItem') && !hbfJs.includes('ySave') && !hbfJs.includes('fetch('), '発売日カレンダー：「予約したものだけ」は ot-yoyaku を読むだけで、押したかどうかは保存しない');
  ok(readFileSync('dist/about/index.html', 'utf8').includes('<p class="fl">発売日カレンダー　<a href="/chiikawa/hatsubai/">ちいかわ</a>'), 'いちばん下に発売日カレンダーへのリンク');
  ok(readFileSync('dist/chiikawa/index.html', 'utf8').includes('<h2>もうすぐ発売</h2>'), 'キャラのページに「もうすぐ発売」');
  const { parseSalesDate, kindOf } = await import('./lib/books.mjs');
  ok(kindOf('006514', '') === 'おもちゃ' && kindOf('006502', 'Nintendo Switch 2') === 'ゲーム' && kindOf('001004/001017') === '本', '発売日カレンダー：種類の見分け');
  ok(parseSalesDate('2026年11月20日').ymd === '2026-11-20' && parseSalesDate('2026年12月下旬').label === '12月下旬' && parseSalesDate('2027年春').year && parseSalesDate('未定') === null, '発売日の読み取り');
}

// 3. 探す（Cloudflare の関数）を、楽天の返事の見本で確かめる
{
  const fn = await import(pathToFileURL(resolve('functions/search/[[path]].js')).href);
  const sample = readFileSync('test/fixture-search.json', 'utf8');
  const tpl = readFileSync('dist/search/index.html', 'utf8');
  const env = {
    RAKUTEN_APPLICATION_ID: 'test-app',
    RAKUTEN_ACCESS_KEY: 'pk_test',
    RAKUTEN_AFFILIATE_ID: 'test.aff',
    ASSETS: { fetch: async () => new Response(tpl, { headers: { 'Content-Type': 'text/html' } }) },
  };
  const realFetch = globalThis.fetch;
  const run = async (path, reply) => {
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url: new URL(url), init });
      const r = typeof reply === 'function' ? reply(calls.length) : reply;
      return new Response(r.body ?? '', { status: r.status ?? 200 });
    };
    try {
      const res = await fn.onRequestGet({ request: new Request(`https://nyuka-techo.com${path}`), env, waitUntil: () => {} });
      return { res, html: await res.text(), calls };
    } finally {
      globalThis.fetch = realFetch;
    }
  };

  const a = await run('/search/?c=chiikawa&q=%E3%83%8F%E3%83%81%E3%83%AF%E3%83%AC', { body: sample });
  const sent = a.calls[0];
  ok(a.res.status === 200, '探す：ページが返る');
  ok(sent?.url.searchParams.get('keyword') === 'ちいかわ ハチワレ', '探す：キャラ名をつけて楽天に聞く');
  ok(sent?.url.searchParams.get('NGKeyword')?.startsWith('中古'), '探す：楽天側でも中古を外してもらう');
  ok(sent?.url.searchParams.get('availability') === '1', '探す：買えるものだけ聞く');
  ok(sent?.init?.headers?.Referer === 'https://nyuka-techo.com/', '探す：Referer をつける（楽天の「許可されたWebサイト」の nyuka-techo.com）');
  const links = [...a.html.matchAll(/<a href="https:\/\/hb\.afl\.rakuten\.co\.jp\/hgc\/[^"]+" target="_blank" rel="sponsored nofollow noopener">/g)].length;
  ok(links === 2, `探す：中古と「〜風」を外して2件出す（${links}件）`);
  ok(a.html.includes('<span class="tg">予約</span>') && a.html.includes('締切 12/31'), '探す：予約と締切の印が出る（12/31 の締切は、いつ動かしても過ぎていない日）');
  ok(a.html.includes('<title>「ハチワレ」のちいかわグッズ｜'), '探す：タイトルに言葉が入る');
  ok(a.html.includes('value="ハチワレ"'), '探す：入れた言葉が欄に残る');
  ok(a.html.includes('<p class="asof">楽天市場で1,234件</p>') && /<p class="asof end">[^<]*時点の価格<\/p><\/section>/.test(a.html), '探す：件数は上、価格の時刻は結果のいちばん下');
  ok(a.html.includes('<p class="ad"><b>広告</b>楽天アフィリエイトを利用しています</p>') && a.html.includes(credit), '探す：広告の表示とクレジットがある');
  ok(a.html.includes('noindex') && a.res.headers.get('X-Robots-Tag')?.includes('noindex'), '探す：検索エンジンに載せない');
  ok(a.html.includes('次のページ') && a.html.includes('1／30'), '探す：ページ送りがある（30ページまで）');
  ok(a.html.includes('<p class="so"><b>標準</b>') && a.html.includes('安い順'), '探す：並び順は結果の上の文字リンク');
  const own = a.html.replace(/<template[\s\S]*?<\/template>/g, '').replace(/<span class="(nm|sh)">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, ' ');
  ok(!emoji.test(own) && !banned.some((w) => own.includes(w)), '探す：絵文字と使わない言葉がない');

  const e = await run('/search/?c=chiikawa&q=%E3%81%A1%E3%81%84%E3%81%8B%E3%82%8F', { body: sample });
  ok(e.calls[0]?.url.searchParams.get('keyword') === 'ちいかわ', '探す：キャラ名と同じ言葉は重ねない');

  const b = await run('/search/?c=chiikawa', { body: sample });
  ok(b.calls.length === 0 && b.html === tpl, '探す：言葉がないときは楽天に聞かず、ふつうのページを返す');

  const c = await run('/search/?c=pokemon&q=%E3%83%94%E3%82%AB', { status: 429, body: '{}' });
  ok(c.calls.length === 2 && c.html.includes('混みあっています') && c.res.headers.get('Cache-Control') === 'no-store', '探す：混んでいるときは1回やり直して、ためずに知らせる');

  const d = await run('/search/?c=pokemon&q=x&p=99', { status: 400, body: '{}' });
  ok(d.calls[0]?.url.searchParams.get('page') === '30' && d.html.includes('ほかの言葉で'), '探す：30ページより先は30ページにし、言葉の問題を知らせる');

  // 作品は言葉から見分ける（2026-10-28）。作品を選ぶボタンはない
  const enc = (t) => encodeURIComponent(t);
  ok(!readFileSync('dist/search/index.html', 'utf8').includes('role="radiogroup"'), '探す：作品を選ぶボタンを置かない（言葉だけ）');
  const f = await run(`/search/?q=${enc('クロミ ポーチ')}`, { body: sample });
  ok(f.calls[0]?.url.searchParams.get('keyword') === 'サンリオ クロミ ポーチ', '探す：言葉のキャラ名から作品を見分ける（クロミ → サンリオ）');
  const h = await run(`/search/?c=chiikawa&q=${enc('クロミ')}`, { body: sample });
  ok(h.calls[0]?.url.searchParams.get('keyword') === 'サンリオ クロミ', '探す：言葉に作品があれば、前の作品より言葉を優先');
  const g = await run(`/search/?q=${enc('マグカップ')}`, { body: sample });
  ok(g.calls.length === 0 && g.html.includes('どの作品で探しますか') && g.html.includes(`<a href="/search/?c=chiikawa&amp;q=${enc('マグカップ')}">ちいかわ</a>`), '探す：作品名もキャラ名もないときは楽天に聞かず、作品を選んでもらう');
  const u = await run(`/search/?q=${enc('うさぎ')}`, { body: sample });
  ok(u.calls.length === 0, '探す：名前だけでは別の物とまぎれる推しキャラ（うさぎ）では作品を決めない');
  const i2 = await run(`/search/?c=sanrio&q=${enc('マグカップ')}`, { body: sample });
  ok(i2.calls[0]?.url.searchParams.get('keyword') === 'サンリオ マグカップ' && i2.html.includes('<input type="hidden" name="c" value="sanrio">') && i2.html.includes('ほかの作品で「マグカップ」を探す'), '探す：選んだ作品で探し、続けて探すときも同じ作品・ほかの作品でも試せる');
  const k = await run('/search/?q=', { body: sample });
  ok(k.calls.length === 0 && k.html === tpl, '探す：言葉が空のときは、ふつうのページを返す');
}

// 4. 公式の最新情報（Cloudflare の関数）：開いたときに YouTube から取って入れる
{
  const fn = await import(pathToFileURL(resolve('functions/koushiki/[[path]].js')).href);
  const yt = JSON.parse(readFileSync('test/fixture-yt.json', 'utf8'));
  const tpl = readFileSync('dist/koushiki/index.html', 'utf8');
  const realFetch = globalThis.fetch;
  const run = async (env) => {
    const calls = [];
    globalThis.fetch = async (url) => {
      const u = new URL(url);
      calls.push(u);
      const body = u.pathname.endsWith('/channels') ? yt.channels : yt.playlist;
      return new Response(JSON.stringify(body), { status: 200 });
    };
    try {
      const res = await fn.onRequestGet({
        request: new Request('https://nyuka-techo.com/koushiki/'),
        env: { ...env, ASSETS: { fetch: async () => new Response(tpl, { headers: { 'Content-Type': 'text/html' } }) } },
        waitUntil: () => {},
      });
      return { res, html: await res.text(), calls };
    } finally {
      globalThis.fetch = realFetch;
    }
  };
  const a = await run({ YOUTUBE_API_KEY: 'test-key' });
  const kinds = a.calls.map((u) => u.pathname.split('/').pop());
  // 呼ぶ回数はチャンネルの数から：チャンネルごとに playlistItems.list 1回、古いユーザー名・ハンドルのチャンネルだけ channels.list も1回
  const chs = chars.flatMap((c) => c.youtube ?? []);
  const wantPl = chs.length;
  const wantCh = chs.filter((ch) => ch.forUsername || ch.forHandle).length;
  ok(kinds.filter((k) => k === 'playlistItems').length === wantPl && kinds.filter((k) => k === 'channels').length === wantCh && !kinds.includes('search'), `公式の最新情報：1回開くと playlistItems.list ${wantPl}回・channels.list ${wantCh}回（search.list は使わない）（${kinds.join('・')}）`);
  ok(a.html.includes('https://www.youtube.com/watch?v=aaaaaaaaaa1') && !a.html.includes('aaaaaaaaaa9') && a.html.includes('10/16・ちいかわマーケット公式'), '公式の最新情報：公開の動画だけ並ぶ');
  ok(a.html.includes('<a href="https://www.youtube.com/channel/UCTaQ1acgUkNynUbhh-Fhylw" target="_blank" rel="noopener"><img src="/youtube-logo.svg" width="90" height="20" alt="YouTube"></a>') && a.html.includes('<a href="https://www.youtube.com/user/sanriojapan"'), '公式の最新情報：動画の上に、押すと公式チャンネルへ行く YouTube のロゴ');
  ok(!a.html.includes('hb.afl.rakuten.co.jp') && !a.html.includes('<template class="bnt">') && !a.html.includes('<!--yt:'), '公式の最新情報：楽天の広告がなく、目印は残らない');
  ok(a.res.headers.get('Cache-Control') === 'public, max-age=3600', '公式の最新情報：ためるのは1時間まで');
  const b = await run({});
  ok(b.calls.length === 0 && !b.html.includes('<ul class="vids">') && !b.html.includes('<!--yt:') && b.res.headers.get('Cache-Control') === 'no-store', '公式の最新情報：キーがないときは YouTube に聞かず、動画なしで出す');
}

// 5. 引っ越し：古いアドレスと www を nyuka-techo.com へ 301（Cloudflare の関数 functions/_middleware.js）
{
  const mw = await import(pathToFileURL(resolve('functions/_middleware.js')).href);
  const go = async (u) => {
    let passed = false;
    const res = await mw.onRequest({ request: new Request(u), next: async () => ((passed = true), new Response('ok')) });
    return { res, passed };
  };
  const a = await go('https://oshi-techo.pages.dev/chiikawa/yosan/?x=1');
  const b = await go('https://www.nyuka-techo.com/');
  const c = await go('https://pr-18.oshi-techo.pages.dev/chiikawa/');
  const d = await go('https://nyuka-techo.com/chiikawa/');
  ok(a.res.status === 301 && a.res.headers.get('Location') === 'https://nyuka-techo.com/chiikawa/yosan/?x=1', '引っ越し：oshi-techo.pages.dev は同じページの nyuka-techo.com へ 301');
  ok(b.res.status === 301 && b.res.headers.get('Location') === 'https://nyuka-techo.com/', '引っ越し：www は nyuka-techo.com へ 301');
  ok(c.passed && d.passed, '引っ越し：プレビューと nyuka-techo.com はそのまま');
  const e = await go('https://nyuka-techo.com/finalfantasy/oshi/cloud/');
  const f = await go('https://nyuka-techo.com/josei/');
  const g = await go('https://oshi-techo.pages.dev/finalfantasy');
  ok(e.res.status === 301 && e.res.headers.get('Location') === 'https://nyuka-techo.com/game/' && f.res.status === 301 && f.res.headers.get('Location') === 'https://nyuka-techo.com/anime/', 'なくしたページ：外した作品とコーナーは近いページへ 301');
  ok(g.res.status === 301, 'なくしたページ：古いアドレスからも転送される');
  ok(mw.MOVED_PATHS.every(([from]) => !chars.some((x) => `/${x.slug}/` === from) && !corners.some((k) => `/${k.slug}/` === from)), 'なくしたページ：いまある作品・コーナーを転送していない');
  ok(`https://${mw.CANONICAL_HOST}/` === settings.siteUrl && (await import('./lib/rakuten-core.mjs')).SITE_ORIGIN === `https://${mw.CANONICAL_HOST}`, '引っ越し：転送先・サイトのURL・楽天の Referer がそろっている');
}

// 見張り（scripts/mihari.mjs・.github/workflows/mihari.yml）の判定。GitHub に聞かない
{
  const r = spawnSync(process.execPath, ['scripts/mihari-test.mjs'], { encoding: 'utf8' });
  const ngs = String(r.stdout ?? '').split('\n').filter((l) => l.startsWith('NG'));
  ok(r.status === 0, `見張り：判定のテスト（scripts/mihari-test.mjs）${ngs.length ? ` ${ngs.join(' / ')}` : ''}`);
}

// マージの印（scripts/merge-ok.mjs・.github/workflows/merge-ok.yml）の判定。GitHub に聞かない
{
  const r = spawnSync(process.execPath, ['scripts/merge-ok-test.mjs'], { encoding: 'utf8' });
  const ngs = String(r.stdout ?? '').split('\n').filter((l) => l.startsWith('NG'));
  ok(r.status === 0, `マージの印：判定のテスト（scripts/merge-ok-test.mjs）${ngs.length ? ` ${ngs.join(' / ')}` : ''}`);
}

console.log(failed ? `\n${failed}件のNG` : '\nすべてOK');
process.exit(failed ? 1 : 0);
