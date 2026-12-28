/* Florexia - sabitler, mağaza, görevler ve veri deposu */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data.json');
const MAX_LEVEL = 985;

function weekKey(d = new Date()) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
  return date.getUTCFullYear() + '-W' + week;
}

/* Haftanin baslangici: ISO haftasinin pazartesi 00:00 UTC zamani */
function weekStartTs(d = new Date()) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - (dayNum - 1));
  return date.getTime();
}

const CLUB_MAX = 145;
const N = (tr, en) => ({ tr, en });

/* Çerçeveler: isim yok, sadece fiyat. Bazıları rozet veya görevle açılır. */
const FRAMES = [
  { id: 'frame_lace', price: 200 },
  { id: 'frame_ornate', price: 300 },
  { id: 'frame_birds', price: 150 },
  { id: 'frame_text', price: 700 },
  { id: 'frame_heart', price: 400 },
  { id: 'frame_flowers', price: 0, questOnly: true },
  { id: 'frame_net', price: 50 },
  { id: 'frame_gothic', price: 400 },
  { id: 'frame_flag', price: 0, badgeOnly: 'red_flag' },
  { id: 'frame_snow', price: 600 },
  { id: 'frame_bow', price: 900 },
  { id: 'frame_ribbon', price: 50 },
  { id: 'frame_lily', price: 800 },
  { id: 'frame_master', price: 0, badgeOnly: 'game_master' },
  { id: 'frame_pearl', price: 1000 },
  { id: 'frame_gothic2', price: 0, questOnly: true },
  { id: 'frame_lacebow', price: 200 },
  { id: 'frame_smoke', price: 300 },
  { id: 'frame_snake', price: 3000 },
  { id: 'frame_floral', price: 1000 },
  { id: 'frame_heartlace', price: 800 },
  { id: 'frame_wings', price: 700 },
  { id: 'frame_music', price: 300 },
  { id: 'frame_piano', price: 400 },
  { id: 'frame_cathedral', price: 1000 },
  { id: 'frame_rosegarland', price: 500 },
  { id: 'frame_inksplash', price: 300 },
  { id: 'frame_silverfiligree', price: 200 },
  { id: 'frame_crystal', price: 100 },
  { id: 'frame_blueskulls', price: 450 },
  { id: 'frame_thorns', price: 0, questOnly: true },
  { id: 'frame_inkring', price: 0, questOnly: true },
  { id: 'frame_diamondwreath', price: 800 },
  { id: 'frame_heroic', price: 0, questOnly: true },
  { id: 'frame_billionaire', price: 0, badgeOnly: 'billionaire' }
];
/* Ayakkabılar: isim yok, sadece fiyat. Görselleri ve karakter çizimi id'ye bağlı. */
const SHOES = [
  { id: 'shoe_none', price: 0 },
  { id: 'shoe_bunny', price: 500 },
  { id: 'shoe_cat_black', price: 400 },
  { id: 'shoe_skull_black', price: 400 },
  { id: 'shoe_grey_boot', price: 200 },
  { id: 'shoe_cowboy', price: 700 },
  { id: 'shoe_black_heel', price: 500 },
  { id: 'shoe_black_heelboot', price: 400 },
  { id: 'shoe_white_heel', price: 500 },
  { id: 'shoe_pink_slipper', price: 100 },
  { id: 'shoe_cat_tri', price: 600 },
  { id: 'shoe_deer', price: 600 },
  { id: 'shoe_pink_bow', price: 400 },
  { id: 'shoe_pink_heart', price: 200 },
  { id: 'shoe_black_boot', price: 150 },
  { id: 'shoe_black_sneaker', price: 50 }
];
function dayCount(since, nowTs) {
  const s = Number(since);
  if (!s || !Number.isFinite(s)) return 1;
  const tz = 3 * 3600000;
  const a = Math.floor((s + tz) / 86400000);
  const b = Math.floor(((nowTs == null ? Date.now() : nowTs) + tz) / 86400000);
  return Math.max(1, b - a + 1);
}
/* Şapkalar: kasket ücretsiz, diğerleri elmaslı */
const HATS = [
  { id: 'hat_none', name: N('Şapkasız', 'No Hat') },
  { id: 'hat_cap', name: N('Kasket', 'Cap'), price: 0 },
  { id: 'hat_beanie', name: N('Bere', 'Beanie'), price: 20 },
  { id: 'hat_top', name: N('Silindir Şapka', 'Top Hat'), price: 100 },
  { id: 'hat_witch', name: N('Cadı Şapkası', 'Witch Hat'), price: 250 },
  { id: 'hat_crown', name: N('Taç', 'Crown'), price: 1000 },
  { id: 'hat_cowboy', name: N('Kovboy Şapkası', 'Cowboy Hat'), price: 700 },
  { id: 'hat_furbucket', name: N('Fur Bucket Şapka', 'Fur Bucket Hat'), price: 300 },
  { id: 'hat_earmuffs', name: N('Kulaklık Şapka', 'Earmuff Hat'), price: 400 },
  { id: 'hat_fedora', name: N('Fötr Şapka', 'Fedora Hat'), price: 100 },
  { id: 'hat_grandcrown', name: N('Büyük Taç', 'Grand Crown'), price: 5000 },
  { id: 'hat_cowboyskull', name: N('Kafataslı Kovboy Şapkası', 'Skull Cowboy Hat'), sheriffMin: 400, gender: 'e' },
  { id: 'hat_cowboywhite', name: N('Beyaz Kovboy Şapkası', 'White Cowboy Hat'), sheriffMin: 400, gender: 'k' },
  { id: 'hat_crownrich', name: N('Zengin Taç', 'Rich Girl Crown'), badgeOnly: 'rich_girl' },
  { id: 'hat_crownrichman', name: N('Zengin Taç', 'Rich Man Crown'), badgeOnly: 'rich_man' },
  { id: 'hat_screammask', name: N('Scream Maskesi', 'Scream Mask'), killerMin: 400 },
  { id: 'hat_redhorns', name: N('Kırmızı Boynuzlar', 'Red Horns'), price: 500 },
  { id: 'hat_blackhorns', name: N('Siyah Boynuzlar', 'Black Horns'), price: 700 },
  { id: 'hat_sleepmask_white', name: N('Beyaz Uyku Maskesi', 'White Sleep Mask'), price: 150 },
  { id: 'hat_sleepmask_pink', name: N('Pembe Uyku Maskesi', 'Pink Sleep Mask'), price: 150 },
  { id: 'hat_whitevenetian', name: N('Beyaz Balo Maskesi', 'White Masquerade Mask'), price: 600 },
  { id: 'hat_blacklace', name: N('Siyah Dantelli Maske', 'Black Lace Mask'), price: 700 },
  { id: 'hat_catmask', name: N('Siyah Kedi Maskesi', 'Black Cat Mask'), badgeOnly: 'red_flag' }
];
const RINGS = [
  { id: 'ring_evyrcsy', price: 900, tier: 1, name: N('Evyrcsy', 'Evyrcsy'), desc: N('Düşük değerli yüzük', 'Low value ring') },
  { id: 'ring_flonexia', price: 2000, tier: 2, name: N('Flonexia', 'Flonexia'), desc: N('Orta değerli yüzük', 'Medium value ring') },
  { id: 'ring_joexsia', price: 4000, tier: 3, name: N('Joexsia', 'Joexsia'), desc: N('Yüksek değerli yüzük', 'High value ring') },
  { id: 'ring_wistxeria', price: 6000, tier: 4, name: N('Wistxeria', 'Wistxeria'), desc: N('En yüksek değerli yüzük', 'Highest value ring') }
];
const GIFTS = [
  { id: 'gift_rose', price: 10, fame: 10, name: N('Gül', 'Rose'), icon: 'rose' },
  { id: 'gift_teddy', price: 25, fame: 25, name: N('Oyuncak Ayı', 'Teddy Bear'), icon: 'teddy' },
  { id: 'gift_choco', price: 50, fame: 50, name: N('Çikolata', 'Chocolate'), icon: 'choco' },
  { id: 'gift_cake', price: 80, fame: 80, name: N('Pasta', 'Cake'), icon: 'cake' },
  { id: 'gift_fireworks', price: 120, fame: 120, name: N('Havai Fişek', 'Fireworks'), icon: 'fireworks' },
  { id: 'gift_crown', price: 300, fame: 300, name: N('Taç', 'Crown'), icon: 'crown' },
  { id: 'gift_dragon', price: 800, fame: 800, name: N('Ejderha', 'Dragon'), icon: 'dragon' },
  { id: 'gift_redroses', price: 75, fame: 75, name: N('Kırmızı Gül Buketi', 'Red Rose Bouquet'), icon: 'gift', img: '/img/gifts/gift_redroses.png' },
  { id: 'gift_goldstar', price: 200, fame: 300, name: N('Simli Altın Yıldız', 'Glitter Gold Star'), icon: 'gift', img: '/img/gifts/gift_goldstar.png' },
  { id: 'gift_redbow', price: 25, fame: 15, name: N('Kırmızı Kadife Fiyonk', 'Red Velvet Bow'), icon: 'gift', img: '/img/gifts/gift_redbow.png' },
  { id: 'gift_goldleafstar', price: 300, fame: 400, name: N('Altın Yaprak Yıldız', 'Gold Leaf Star'), icon: 'gift', img: '/img/gifts/gift_goldleafstar.png' },
  { id: 'gift_lovedice', price: 125, fame: 90, name: N('Aşk Zarları', 'Love Dice'), icon: 'gift', img: '/img/gifts/gift_lovedice.png' },
  { id: 'gift_loverecord', price: 500, fame: 675, name: N('Aşk Plağı', 'Love Record'), icon: 'gift', img: '/img/gifts/gift_loverecord.png' },
  { id: 'gift_heartarrow', price: 600, fame: 700, name: N('Oklu Kalp', 'Heart with Arrow'), icon: 'gift', img: '/img/gifts/gift_heartarrow.png' },
  { id: 'gift_cocktail', price: 900, fame: 1000, name: N('Aşk Kokteyli', 'Love Cocktail'), icon: 'gift', img: '/img/gifts/gift_cocktail.png' },
  { id: 'gift_grapecocktail', price: 900, fame: 1000, name: N('Greyfurt Kokteyli', 'Grapefruit Cocktail'), icon: 'gift', img: '/img/gifts/gift_grapecocktail.png' },
  { id: 'gift_redvelvet', price: 500, fame: 600, name: N('Kırmızı Kadife Dilim', 'Red Velvet Slice'), icon: 'gift', img: '/img/gifts/gift_redvelvet.png' },
  { id: 'gift_kiss', price: 100, fame: 50, name: N('Öpücük', 'Kiss Mark'), icon: 'gift', img: '/img/gifts/gift_kiss.png' },
  { id: 'gift_pinkstar', price: 200, fame: 300, name: N('Pembe Simli Yıldız', 'Pink Glitter Star'), icon: 'gift', img: '/img/gifts/gift_pinkstar.png' },
  { id: 'gift_kittycupcake', price: 500, fame: 400, name: N('Kedi Kupkek', 'Kitty Cupcake'), icon: 'gift', img: '/img/gifts/gift_kittycupcake.png' },
  { id: 'gift_heartgem', price: 1000, fame: 900, name: N('Dönen Kalp Mücevher', 'Spinning Heart Gem'), icon: 'gift', img: '/img/gifts/gift_heartgem_spin.gif' },
  { id: 'gift_lovecards', price: 500, fame: 400, name: N('Aşk Kartları', 'Love Cards'), icon: 'gift', img: '/img/gifts/gift_lovecards.png' },
  { id: 'gift_snowglobe', price: 800, fame: 900, name: N('Kalp Kar Küresi', 'Heart Snow Globe'), icon: 'gift', img: '/img/gifts/gift_snowglobe.png' }
];
const UPGRADES = [
  { id: 'upgrade_marriage_slot', price: 100, name: N('2. Evlilik Yeri', '2nd Marriage Slot'), desc: N('Evlilik yerini 2 kişiye çıkarır', 'Unlocks a second marriage slot') }
];

const SKINS = [
  { id: 'skin_light', color: '#ffe0bd', name: N('Açık', 'Light') },
  { id: 'skin_fair', color: '#f6cfa8', name: N('Buğday', 'Fair') },
  { id: 'skin_tan', color: '#e0ac69', name: N('Bronz', 'Tan') },
  { id: 'skin_brown', color: '#b57a4a', name: N('Kahve', 'Brown') },
  { id: 'skin_dark', color: '#7a4a2b', name: N('Koyu', 'Dark') },
  { id: 'skin_elf', color: '#b8e6c8', name: N('Peri', 'Elf') },
  { id: 'skin_sky', color: '#bfe3ff', name: N('Gökyüzü', 'Sky') },
  { id: 'skin_rose', color: '#ffc6dc', name: N('Pembe', 'Rose') }
];

/* Ücretsiz karakter renkleri (gardıropta) */
const COLORS = [
  { id: 'color_burgundy', color: '#9c1730', name: N('Bordo', 'Burgundy') },
  { id: 'color_navy', color: '#2a4a8c', name: N('Lacivert', 'Navy') },
  { id: 'color_pink', color: '#ff9cc4', name: N('Pembe', 'Pink') },
  { id: 'color_red', color: '#e01020', name: N('Kırmızı', 'Red') },
  { id: 'color_green', color: '#2aa04a', name: N('Yeşil', 'Green') },
  { id: 'color_blue', color: '#2f7fe0', name: N('Mavi', 'Blue') },
  { id: 'color_yellow', color: '#f5c62e', name: N('Sarı', 'Yellow') },
  { id: 'color_purple', color: '#8f2fbc', name: N('Mor', 'Purple') },
  { id: 'color_lilac', color: '#c9a0f0', name: N('Lila', 'Lilac') },
  { id: 'color_black', color: '#1d1d24', name: N('Siyah', 'Black') },
  { id: 'color_brown', color: '#8a532d', name: N('Kahverengi', 'Brown') },
  { id: 'color_orange', color: '#f07a25', name: N('Turuncu', 'Orange') }
];

/* Mağazada çerçeveler, yüzükler ve elmaslı şapkalar satılır. Hediyeler profilden gönderilir. */
/* Rozetler (etiketler) - satın alınamaz, koşullarla verilir */
const BADGES = [
  { id: 'rich_girl', name: N('RICH GIRL', 'RICH GIRL'), icon: 'diamond', gender: 'k' },
  { id: 'rich_man', name: N('RICH MAN', 'RICH MAN'), icon: 'diamond', gender: 'e' },
  { id: 'drama_queen', name: N('DRAMA QUEEN', 'DRAMA QUEEN'), icon: 'fire', gender: 'k' },
  { id: 'drama_king', name: N('DRAMA KING', 'DRAMA KING'), icon: 'fire', gender: 'e' },
  { id: 'social_butterfly', name: N('SOSYAL KELEBEK', 'SOCIAL BUTTERFLY'), icon: 'friends', gender: '' },
  { id: 'red_flag', name: N('RED FLAG', 'RED FLAG'), icon: 'flag', gender: '' },
  { id: 'it_girl', name: N('IT GIRL', 'IT GIRL'), icon: 'sparkle', gender: 'k' },
  { id: 'it_boy', name: N('IT BOY', 'IT BOY'), icon: 'sparkle', gender: 'e' },
  { id: 'sheriff_badge', name: N('SHERRIF ✪', 'SHERIFF ✪'), icon: 'gun', gender: '' },
  { id: 'murder_badge', name: N('MURDER ★', 'MURDER ★'), icon: 'knife', gender: '' },
  { id: 'innocent_badge', name: N('INNOCENT ✫', 'INNOCENT ✫'), icon: 'innocent', gender: '' },
  { id: 'hero_badge', name: N('HERO ✰', 'HERO ✰'), icon: 'shield', gender: '' },
  { id: 'game_master', name: N('GAME MASTER', 'GAME MASTER'), icon: 'crown', gender: '' },
  { id: 'billionaire', name: N('BILLIONAIRE', 'BILLIONAIRE'), icon: 'diamond', gender: '' },
  { id: 'chaos_creator', name: N('CHAOS CREATOR', 'CHAOS CREATOR'), icon: 'skull', gender: '' },
  { id: 'green_flag', name: N('GREEN FLAG', 'GREEN FLAG'), icon: 'flag', gender: '' },
  { id: 'lovesick_girl', name: N('LOVESICK GIRL', 'LOVESICK GIRL'), icon: 'heart-broken', gender: 'k' },
  { id: 'lovesick_boy', name: N('LOVESICK BOY', 'LOVESICK BOY'), icon: 'heart-broken', gender: 'e' },
  { id: 'fashion_icon', name: N('FASHION ICON', 'FASHION ICON'), icon: 'shop', gender: '' },
  { id: 'pro_player', name: N('PRO PLAYER', 'PRO PLAYER'), icon: 'gun', gender: '' },
  { id: 'sleepyhead', name: N('SLEEPYHEAD', 'SLEEPYHEAD'), icon: 'moon', gender: '' },
  { id: 'millionaire', name: N('MILLIONAIRE', 'MILLIONAIRE'), icon: 'diamond', gender: '' },
  { id: 'copcatan', name: N('ÇÖPÇATAN', 'MATCHMAKER'), icon: 'heart', gender: '' },
  { id: 'flirt_master', name: N('FLIRT MASTER', 'FLIRT MASTER'), icon: 'heart', gender: '' },
  { id: 'night_owl', name: N('NIGHT OWL', 'NIGHT OWL'), icon: 'moon', gender: '' }
];
const BADGES_BY_ID = {};
for (const b of BADGES) BADGES_BY_ID[b.id] = b;

const SHOP = [...FRAMES.filter(f => !f.badgeOnly), ...SHOES.filter(s => s.id !== 'shoe_none'), ...RINGS, ...HATS.filter(h => h.id !== 'hat_none' && h.id !== 'hat_cap' && !h.badgeOnly && !h.sheriffMin && !h.killerMin)];
const SHOP_BY_ID = {};
for (const it of [...SHOP, ...GIFTS, ...UPGRADES]) SHOP_BY_ID[it.id] = it;

function catOf(id) {
  if (id.startsWith('frame_')) return 'frame';
  if (id.startsWith('shoe_')) return 'shoe';
  if (id.startsWith('hat_')) return 'hat';
  if (id.startsWith('ring_')) return 'ring';
  if (id.startsWith('gift_')) return 'gift';
  if (id.startsWith('upgrade_')) return 'upgrade';
  return 'other';
}

const MUSIC_TRACKS = [
  { id: 'track_florex', name: N('Florex Teması', 'Florex Theme') },
  { id: 'track_garden', name: N('Bahçe Esintisi', 'Garden Breeze') },
  { id: 'track_mansion', name: N('Malikane Gecesi', 'Mansion Night') },
  { id: 'track_wedding', name: N('Düğün Çanları', 'Wedding Bells') }
];

const QUEST_POOL = [
  { id: 'q_play3', type: 'play_games', target: 3, reward: { diamonds: 40 }, text: N('3 oyun oyna', 'Play 3 games') },
  { id: 'q_play6', type: 'play_games', target: 6, reward: { diamonds: 70 }, text: N('6 oyun oyna', 'Play 6 games') },
  { id: 'q_play10', type: 'play_games', target: 10, reward: { diamonds: 100 }, text: N('10 oyun oyna', 'Play 10 games') },
  { id: 'q_play20', type: 'play_games', target: 20, reward: { diamonds: 180 }, text: N('20 oyun oyna', 'Play 20 games') },
  { id: 'q_play40', type: 'play_games', target: 40, reward: { diamonds: 320 }, text: N('40 oyun oyna', 'Play 40 games') },
  { id: 'q_win1', type: 'win_games', target: 1, reward: { diamonds: 50 }, text: N('1 oyun kazan', 'Win 1 game') },
  { id: 'q_win3', type: 'win_games', target: 3, reward: { diamonds: 120 }, text: N('3 oyun kazan', 'Win 3 games') },
  { id: 'q_win5', type: 'win_games', target: 5, reward: { diamonds: 180 }, text: N('5 oyun kazan', 'Win 5 games') },
  { id: 'q_win10', type: 'win_games', target: 10, reward: { diamonds: 300 }, text: N('10 oyun kazan', 'Win 10 games') },
  { id: 'q_win25', type: 'win_games', target: 25, reward: { frame: 'frame_flowers' }, text: N('25 oyun kazan', 'Win 25 games') },
  { id: 'q_win100', type: 'win_games', target: 100, reward: { frame: 'frame_gothic2' }, text: N('100 oyun kazan', 'Win 100 games') },
  { id: 'q_win50', type: 'win_games', target: 50, reward: { diamonds: 1000 }, text: N('50 oyun kazan', 'Win 50 games') },
  { id: 'q_winsheriff1', type: 'win_sheriff', target: 1, reward: { diamonds: 60 }, text: N('Şerif olarak 1 oyun kazan', 'Win 1 game as Sheriff') },
  { id: 'q_winsheriff3', type: 'win_sheriff', target: 3, reward: { diamonds: 150 }, text: N('Şerif olarak 3 oyun kazan', 'Win 3 games as Sheriff') },
  { id: 'q_winsheriff10', type: 'win_sheriff', target: 10, reward: { diamonds: 400 }, text: N('Şerif olarak 10 oyun kazan', 'Win 10 games as Sheriff') },
  { id: 'q_winkiller1', type: 'win_killer', target: 1, reward: { diamonds: 60 }, text: N('Katil olarak 1 oyun kazan', 'Win 1 game as Killer') },
  { id: 'q_winkiller3', type: 'win_killer', target: 3, reward: { diamonds: 150 }, text: N('Katil olarak 3 oyun kazan', 'Win 3 games as Killer') },
  { id: 'q_winkiller10', type: 'win_killer', target: 10, reward: { diamonds: 400 }, text: N('Katil olarak 10 oyun kazan', 'Win 10 games as Killer') },
  { id: 'q_winhero1', type: 'win_hero', target: 1, reward: { diamonds: 80 }, text: N('Kahraman olarak 1 oyun kazan', 'Win 1 game as Hero') },
  { id: 'q_winhero3', type: 'win_hero', target: 3, reward: { diamonds: 200 }, text: N('Kahraman olarak 3 oyun kazan', 'Win 3 games as Hero') },
  { id: 'q_winhero10', type: 'win_hero', target: 10, reward: { diamonds: 500 }, text: N('Kahraman olarak 10 oyun kazan', 'Win 10 games as Hero') },
  { id: 'q_gift3', type: 'send_gifts', target: 3, reward: { diamonds: 60 }, text: N('3 hediye gönder', 'Send 3 gifts') },
  { id: 'q_gift10', type: 'send_gifts', target: 10, reward: { diamonds: 160 }, text: N('10 hediye gönder', 'Send 10 gifts') },
  { id: 'q_gift25', type: 'send_gifts', target: 25, reward: { diamonds: 350 }, text: N('25 hediye gönder', 'Send 25 gifts') },
  { id: 'q_like5', type: 'like_posts', target: 5, reward: { diamonds: 35 }, text: N('5 gönderi beğen', 'Like 5 posts') },
  { id: 'q_like15', type: 'like_posts', target: 15, reward: { diamonds: 80 }, text: N('15 gönderi beğen', 'Like 15 posts') },
  { id: 'q_like30', type: 'like_posts', target: 30, reward: { diamonds: 160 }, text: N('30 gönderi beğen', 'Like 30 posts') },
  { id: 'q_post1', type: 'post_photo', target: 1, reward: { diamonds: 40 }, text: N('1 fotoğraf gönderisi at', 'Create 1 photo post') },
  { id: 'q_post5', type: 'post_photo', target: 5, reward: { diamonds: 130 }, text: N('5 fotoğraf gönderisi at', 'Create 5 photo posts') },
  { id: 'q_post10', type: 'post_photo', target: 10, reward: { diamonds: 250 }, text: N('10 fotoğraf gönderisi at', 'Create 10 photo posts') },
  { id: 'q_add1', type: 'add_friends', target: 1, reward: { diamonds: 40 }, text: N('1 arkadaş ekle', 'Add 1 friend') },
  { id: 'q_add3', type: 'add_friends', target: 3, reward: { diamonds: 100 }, text: N('3 arkadaş ekle', 'Add 3 friends') },
  { id: 'q_add10', type: 'add_friends', target: 10, reward: { diamonds: 260 }, text: N('10 arkadaş ekle', 'Add 10 friends') },
  { id: 'q_profilelike3', type: 'profile_likes', target: 3, reward: { diamonds: 35 }, text: N('3 profile beğeni at', 'Like 3 profiles') },
  { id: 'q_profilelike10', type: 'profile_likes', target: 10, reward: { diamonds: 90 }, text: N('10 profile beğeni at', 'Like 10 profiles') },
  { id: 'q_buy1', type: 'buy_item', target: 1, reward: { diamonds: 35 }, text: N('Mağazadan 1 eşya al', 'Buy 1 item from the shop') },
  { id: 'q_buy3', type: 'buy_item', target: 3, reward: { diamonds: 90 }, text: N('Mağazadan 3 eşya al', 'Buy 3 items from the shop') },
  { id: 'q_marry1', type: 'marry', target: 1, reward: { diamonds: 120 }, text: N('Evlen', 'Get married') },
  { id: 'q_msg10', type: 'messages', target: 10, reward: { diamonds: 40 }, text: N('10 mesaj gönder', 'Send 10 messages') },
  { id: 'q_msg50', type: 'messages', target: 50, reward: { diamonds: 150 }, text: N('50 mesaj gönder', 'Send 50 messages') }
];
const QUEST_BY_ID = {};
for (const q of QUEST_POOL) QUEST_BY_ID[q.id] = q;

/* Kalıcı görevler: toplam istatistiğe bakılır, dükkanda satılmaz. Kazanılınca çerçeve otomatik verilir. */
const MILESTONE_QUESTS = [
  { id: 'ms_sheriff200', type: 'win_sheriff', target: 200, reward: { frame: 'frame_thorns' }, milestone: true, text: N('Şerif olarak 200 kez kazan', 'Win 200 games as Sheriff') },
  { id: 'ms_killer200', type: 'win_killer', target: 200, reward: { frame: 'frame_inkring' }, milestone: true, text: N('Katil olarak 200 kez kazan', 'Win 200 games as Killer') },
  { id: 'ms_hero200', type: 'win_hero', target: 200, reward: { frame: 'frame_heroic' }, milestone: true, text: N('Kahramanlıkta 200 kez kazan', 'Win 200 games as Rescuer') }
];

/* Seviye ödülleri: her 5 seviyede bir elmas (seviye arttıkça artar). Bazı seviyelerde ayrıca çerçeve. */
const LEVEL_FRAME_REWARDS = { 50: 'frame_gothic', 100: 'frame_wings', 150: 'frame_heartlace', 200: 'frame_snake' };
const LEVEL_REWARD_MAX = 200;
function levelRewardFor(lvl) {
  lvl = Math.floor(Number(lvl) || 0);
  if (lvl < 5 || lvl > LEVEL_REWARD_MAX || lvl % 5 !== 0) return null;
  const r = { level: lvl, diamonds: lvl * 10 };
  if (LEVEL_FRAME_REWARDS[lvl]) r.frame = LEVEL_FRAME_REWARDS[lvl];
  return r;
}

function defaultEquipped() {
  return { frame: 'frame_default', hat: 'hat_none', shoes: 'shoe_none', skin: 'skin_light', color: 'color_burgundy', badge: '' };
}
function defaultInventory() {
  return { frames: ['frame_default'], rings: [], hats: ['hat_none', 'hat_cap'], shoes: ['shoe_none'] };
}

/* ---------- Depo ---------- */
let db = { users: {}, sessions: {}, suggestions: [], reports: [], conversations: {}, clubs: {}, stories: [], confessions: [], notes: [], weekKey: weekKey(), badgeVotes: { drama: null, it: null }, badgeWinners: [] };
let saveTimer = null;
let onChange = null;
function setOnChange(fn) { onChange = fn; }

function load() {
  if (globalThis.__FLOREXIA_WORKER) return;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      db = Object.assign(db, raw);
      if (!db.users) db.users = {};
      if (!db.sessions) db.sessions = {};
      if (!db.conversations) db.conversations = {};
      if (!db.suggestions) db.suggestions = [];
      if (!db.reports) db.reports = [];
      if (!db.clubs || typeof db.clubs !== 'object') db.clubs = {};
      if (!db.badgeVotes) db.badgeVotes = { drama: null, it: null };
      if (!Array.isArray(db.badgeWinners)) db.badgeWinners = [];
      if (!Array.isArray(db.stories)) db.stories = [];
      if (!Array.isArray(db.confessions)) db.confessions = [];
  if (!Array.isArray(db.notes)) db.notes = [];
  if (!Array.isArray(db.notes)) db.notes = [];
      if (!Array.isArray(db.notes)) db.notes = [];
    }
  } catch (e) { console.error('Veri yüklenemedi:', e.message); }
  for (const u of Object.values(db.users)) normalizeUser(u);
  for (const c of Object.values(db.conversations || {})) if (c && !Array.isArray(c.messages)) c.messages = [];
  for (const c of Object.values(db.clubs || {})) normalizeClub(c);
}
function normalizeClub(c) {
  if (!c || typeof c !== 'object') return;
  c.name = c.name || 'Kulüp';
  c.bio = c.bio || '';
  c.avatar = c.avatar || '';
  c.owners = Array.isArray(c.owners) ? c.owners : (c.ownerId ? [c.ownerId] : []);
  c.admins = Array.isArray(c.admins) ? c.admins : [];
  c.members = Array.isArray(c.members) ? c.members : [];
  c.createdAt = c.createdAt || Date.now();
}
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const payload = JSON.stringify(db);
    if (globalThis.__FLOREXIA_WORKER) {
      if (onChange) try { onChange(); } catch (e) { /* ignore */ }
      return;
    }
    fs.writeFile(DATA_FILE, payload, (err) => {
      if (err) console.error('Kayıt hatası:', err.message);
      else if (onChange) try { onChange(); } catch (e) { /* ignore */ }
    });
  }, 400);
}
function saveNow() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  const payload = JSON.stringify(db);
  if (globalThis.__FLOREXIA_WORKER) {
    if (onChange) try { onChange(); } catch (e) { /* ignore */ }
    return;
  }
  fs.writeFile(DATA_FILE, payload, (err) => {
    if (err) console.error('Kayıt hatası:', err.message);
    else if (onChange) try { onChange(); } catch (e) { /* ignore */ }
  });
}
/* Doğum günü: yıl yok, sadece ay ve gün. Geçersizse null döner. */
function cleanBirthday(v) {
  if (!v || typeof v !== 'object') return null;
  const month = Number(v.month), day = Number(v.day);
  if (!Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12) return null;
  const dim = new Date(Date.UTC(2024, month, 0)).getUTCDate();
  if (day < 1 || day > dim) return null;
  return { month, day };
}
/* Doğum gününe kalan gün sayısı (bugün = 0). Türkiye saati (UTC+3) ile hesaplanır. */
function birthdayDaysUntil(b, nowTs) {
  const bd = cleanBirthday(b);
  if (!bd) return null;
  const tz = 3 * 3600000;
  const t = new Date((nowTs == null ? Date.now() : nowTs) + tz);
  const y = t.getUTCFullYear();
  const today = Date.UTC(y, t.getUTCMonth(), t.getUTCDate());
  const targetFor = (yy) => {
    const dim = new Date(Date.UTC(yy, bd.month, 0)).getUTCDate();
    return Date.UTC(yy, bd.month - 1, Math.min(bd.day, dim));
  };
  let target = targetFor(y);
  if (target < today) target = targetFor(y + 1);
  return Math.round((target - today) / 86400000);
}
/* Buluttan gelen veriyi mevcut db nesnesinin içine yazar (db referansı değişmez). */
function applyRemote(raw) {
  if (!raw || typeof raw !== 'object') return false;
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, { users: {}, sessions: {}, suggestions: [], reports: [], conversations: {}, clubs: {}, confessions: [], notes: [], weekKey: weekKey() }, raw);
  if (!db.users) db.users = {};
  if (!db.clubs || typeof db.clubs !== 'object') db.clubs = {};
  if (!db.sessions) db.sessions = {};
  if (!db.conversations) db.conversations = {};
  if (!db.suggestions) db.suggestions = [];
  if (!db.reports) db.reports = [];
  if (!db.badgeVotes) db.badgeVotes = { drama: null, it: null };
  if (!Array.isArray(db.badgeWinners)) db.badgeWinners = [];
  if (!Array.isArray(db.stories)) db.stories = [];
  if (!Array.isArray(db.confessions)) db.confessions = [];
  if (!Array.isArray(db.notes)) db.notes = [];
  if (!Array.isArray(db.notes)) db.notes = [];
  for (const u of Object.values(db.users)) normalizeUser(u);
  for (const c of Object.values(db.conversations || {})) if (c && !Array.isArray(c.messages)) c.messages = [];
  for (const c of Object.values(db.clubs || {})) normalizeClub(c);
  return Object.keys(db.users).length > 0;
}

function normalizeUser(u) {
  u.name = u.name || u.username;
  u.bio = u.bio || '';
  u.avatar = u.avatar || '';
  u.banner = u.banner || '';
  u.music = u.music || '';
  u.diamonds = u.diamonds ?? 200;
  u.xp = u.xp ?? 0;
  u.level = u.level ?? 1;
  u.fame = u.fame ?? 0;
  u.weeklyFame = u.weeklyFame ?? 0;
  u.weeklyLikes = u.weeklyLikes ?? 0;
  u.profileLikes = u.profileLikes || [];
  u.profileViewers = Array.isArray(u.profileViewers) ? u.profileViewers : [];
  u.posts = (Array.isArray(u.posts) ? u.posts : []).filter(p => p && typeof p === 'object').map(p => {
    if (!Array.isArray(p.likes)) p.likes = [];
    if (!Array.isArray(p.comments)) p.comments = [];
    if (!Array.isArray(p.medias)) p.medias = p.media ? [p.media] : [];
    if (!p.media && p.medias.length) p.media = p.medias[0];
    return p;
  });
  u.guestbook = (Array.isArray(u.guestbook) ? u.guestbook : []).filter(e => e && typeof e === 'object' && e.id).map(e => {
    if (!Array.isArray(e.likes)) e.likes = [];
    if (!Array.isArray(e.replies)) e.replies = [];
    e.replies = e.replies.filter(r => r && typeof r === 'object');
    return e;
  });
  if (!/^#[0-9a-fA-F]{6}$/.test(u.guestbookColor || '')) u.guestbookColor = '#c9ccd6';
  u.friends = u.friends || [];
  u.friendReqs = u.friendReqs || [];
  u.bestFriends = u.bestFriends || [];
  u.marriages = u.marriages || [];
  u.exMarriages = u.exMarriages || [];
  // Eski kayıtlarda tarih yoksa bugünü 1. gün say
  const fixSince = (arr) => { for (const x of arr) { if (!x.since || !Number.isFinite(Number(x.since))) x.since = x.ts || u.createdAt || Date.now(); } };
  fixSince(u.friends); fixSince(u.bestFriends); fixSince(u.marriages);
  u.birthday = cleanBirthday(u.birthday);
  u.extraMarriageSlot = !!u.extraMarriageSlot;
  u.inventory = Object.assign(defaultInventory(), u.inventory || {});
  u.equipped = Object.assign(defaultEquipped(), u.equipped || {});
  // Eski saç / silah / bıçak alanları kaldırıldı
  delete u.inventory.hairs; delete u.inventory.weapons; delete u.inventory.knives;
  delete u.equipped.hair; delete u.equipped.weapon; delete u.equipped.knife;
  // Sadece yeni çerçeveler geçerli
  const validFrames = new Set(['frame_default', ...FRAMES.map(f => f.id)]);
  u.inventory.frames = (u.inventory.frames || []).filter(id => validFrames.has(id));
  if (!u.inventory.frames.includes('frame_default')) u.inventory.frames.unshift('frame_default');
  if (!validFrames.has(u.equipped.frame)) u.equipped.frame = 'frame_default';
  // Ayakkabılar
  const validShoes = new Set(SHOES.map(s => s.id));
  if (!Array.isArray(u.inventory.shoes)) u.inventory.shoes = ['shoe_none'];
  u.inventory.shoes = u.inventory.shoes.filter(id => validShoes.has(id));
  if (!u.inventory.shoes.includes('shoe_none')) u.inventory.shoes.unshift('shoe_none');
  if (!validShoes.has(u.equipped.shoes) || !u.inventory.shoes.includes(u.equipped.shoes)) u.equipped.shoes = 'shoe_none';
  const validHats = new Set(HATS.map(h => h.id));
  if (!Array.isArray(u.inventory.hats)) u.inventory.hats = ['hat_none', 'hat_cap'];
  u.inventory.hats = u.inventory.hats.filter(id => validHats.has(id));
  if (!u.inventory.hats.includes('hat_none')) u.inventory.hats.unshift('hat_none');
  if (!u.inventory.hats.includes('hat_cap')) u.inventory.hats.push('hat_cap');
  if (u.equipped.hat && validHats.has(u.equipped.hat) && !u.inventory.hats.includes(u.equipped.hat)) u.inventory.hats.push(u.equipped.hat);
  if (!validHats.has(u.equipped.hat) || !u.inventory.hats.includes(u.equipped.hat)) u.equipped.hat = 'hat_none';
  if (Array.isArray(u.profileViewers)) { if (typeof u.profileViews !== 'number') u.profileViews = u.profileViewers.length; delete u.profileViewers; }
  if (typeof u.profileViews !== 'number' || !Number.isFinite(u.profileViews)) u.profileViews = 0;
  u.gifts = Array.isArray(u.gifts) ? u.gifts.slice(0, 50) : [];
  u.badges = Array.isArray(u.badges) ? u.badges : [];
  if (u.equipped && !BADGES_BY_ID[u.equipped.badge]) u.equipped.badge = '';
  u.blocked = u.blocked || [];
  u.clubs = Array.isArray(u.clubs) ? u.clubs : [];
  u.settings = Object.assign({ lang: 'tr', readReceipts: true, showOnline: true }, u.settings || {});
  u.quests = u.quests || [];
  u.questCounts = u.questCounts || {};
  u.sheriffWins = u.sheriffWins || 0;
  u.killerWins = u.killerWins || 0;
  u.heroWins = u.heroWins || 0;
  u.innocentWins = u.innocentWins || 0;
  u.maxDiamonds = u.maxDiamonds || u.diamonds || 0;
  u.gameWins = u.gameWins || 0;
  u.marriageCount = u.marriageCount || 0;
  u.divorceCount = u.divorceCount || 0;
  u.friendRemovals = u.friendRemovals || 0;
  u.bestFriendRemovals = u.bestFriendRemovals || 0;
  u.reportedCount = u.reportedCount || 0;
  u.blockedCount = u.blockedCount || 0;
  u.shipCount = u.shipCount || 0;
  u.nightCount = u.nightCount || 0;
  u.dayCount = u.dayCount || 0;
  u.loginCount = u.loginCount || 0;
  u.banned = !!u.banned;
  u.claimedLevelRewards = Array.isArray(u.claimedLevelRewards) ? u.claimedLevelRewards : [];
  if (!u.profileBg || typeof u.profileBg !== 'object') u.profileBg = null;
  u.level = Math.max(1, Math.min(MAX_LEVEL, levelFromXp(u.xp || 0)));
  u.usernameFreeUsed = u.usernameFreeUsed || 0;
  u.createdAt = u.createdAt || Date.now();
  u.lastSeen = u.lastSeen || Date.now();
  if (!SKINS.find(s => s.id === u.equipped.skin)) u.equipped.skin = 'skin_light';
  if (!COLORS.find(c => c.id === u.equipped.color)) u.equipped.color = 'color_burgundy';
}

function itemName(item, lang) {
  return item && item.name ? (item.name[lang] || item.name.tr) : '';
}

function makeQuests(u) {
  u.quests = [];
  for (let i = 0; i < 3; i++) u.quests.push(pickQuest(u, []));
}
function pickQuest(u, exclude) {
  const used = new Set(exclude);
  const candidates = QUEST_POOL.filter(q => !used.has(q.id) && !u.quests.some(a => a && a.id === q.id));
  if (!candidates.length) return null;
  candidates.sort((a, b) => (u.questCounts[a.id] || 0) - (u.questCounts[b.id] || 0));
  const min = u.questCounts[candidates[0].id] || 0;
  const pool = candidates.filter(q => (u.questCounts[q.id] || 0) === min);
  const q = pool[Math.floor(Math.random() * pool.length)];
  return { id: q.id, progress: 0, done: false };
}

function totalXpForLevel(l) {
  l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(l || 1)));
  if (l <= 1) return 0;
  // Seviye başına gereken XP: 10, 20, 30, ... (toplam birikimli)
  return 5 * l * (l - 1);
}
function levelFromXp(xp) {
  xp = Math.max(0, xp || 0);
  let lo = 1, hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (totalXpForLevel(mid) <= xp) lo = mid; else hi = mid - 1;
  }
  return lo;
}

function publicUser(u, onlineSet) {
  const out = {};
  for (const k of Object.keys(u)) {
    if (k === 'passwordHash' || k === 'token') continue;
    out[k] = u[k];
  }
  out.online = onlineSet ? onlineSet.has(u.id) : false;
  out.frame = (u.equipped && u.equipped.frame) || 'frame_default';
  out.profileViews = (typeof u.profileViews === 'number') ? u.profileViews : (Array.isArray(u.profileViewers) ? u.profileViewers.length : 0);
  out.guestbookCount = (u.guestbook || []).length;
  delete out.guestbook;
  out.postLikes = (u.posts || []).reduce((s, p) => s + ((p && p.likes) || []).length, 0);
  out.likeCount = (u.profileLikes || []).length + out.postLikes;
  out.marriageSlots = 1 + (u.extraMarriageSlot ? 1 : 0);
  out.xpForNext = totalXpForLevel(Math.min(MAX_LEVEL, u.level + 1));
  out.xpForCurrent = totalXpForLevel(u.level);
  return out;
}

function findUserByUsername(username) {
  const un = String(username || '').toLowerCase();
  return Object.values(db.users).find(u => u.username.toLowerCase() === un) || null;
}

function hashPassword(pw) {
  return crypto.createHash('sha256').update('florexia:' + pw).digest('hex');
}

function createUser({ username, password, name, gender, birthday }) {
  const id = crypto.randomBytes(8).toString('hex');
  const token = crypto.randomBytes(16).toString('hex');
  const u = {
    id, token, username, passwordHash: hashPassword(password), name: name || username, gender: gender === 'e' ? 'e' : 'k',
    bio: '', avatar: '', banner: '', music: '',
    diamonds: 200, xp: 0, level: 1, fame: 0, weeklyFame: 0, weeklyLikes: 0,
    profileLikes: [], posts: [], guestbook: [], guestbookColor: '#c9ccd6', profileViews: 0, friends: [], friendReqs: [], bestFriends: [],
    marriages: [], exMarriages: [], extraMarriageSlot: false,
    gifts: [], inventory: defaultInventory(), equipped: defaultEquipped(),
    birthday: cleanBirthday(birthday),
    blocked: [], settings: { lang: 'tr', readReceipts: true, showOnline: true },
    profileBg: null,
    banned: false, claimedLevelRewards: [],
    quests: [], questCounts: {}, usernameFreeUsed: 0, sheriffWins: 0, killerWins: 0, heroWins: 0, innocentWins: 0, maxDiamonds: 200, gameWins: 0, marriageCount: 0, divorceCount: 0, friendRemovals: 0, bestFriendRemovals: 0, reportedCount: 0, blockedCount: 0, shipCount: 0, nightCount: 0, dayCount: 0, loginCount: 0, badges: [], equipped: defaultEquipped(), createdAt: Date.now(), lastSeen: Date.now()
  };
  makeQuests(u);
  db.users[id] = u;
  db.sessions[token] = id;
  save();
  return u;
}

function userByToken(token) {
  const id = db.sessions[token];
  return id ? db.users[id] || null : null;
}

function bestFriendBadgeCount(u, nowTs) {
  const set = new Set((u.bestFriends || []).map(b => b.userId));
  for (const f of (u.friends || [])) {
    if (dayCount(f.since, nowTs) >= 100) set.add(f.userId);
  }
  return set.size;
}
function refreshBadges(u) {
  if (!u) return;
  u.badges = Array.isArray(u.badges) ? u.badges : [];
  const earned = new Set(u.badges);
  const nowTs = Date.now();
  const gender = u.gender;
  const add = (id) => {
    const b = BADGES_BY_ID[id];
    if (!b) return;
    if (b.gender && b.gender !== gender) return;
    earned.add(id);
  };
  u.maxDiamonds = Math.max(u.maxDiamonds || 0, u.diamonds || 0);
  if ((u.maxDiamonds || 0) >= 4500) add(gender === 'k' ? 'rich_girl' : 'rich_man');
  if ((u.maxDiamonds || 0) >= 500000) add('millionaire');
  if ((u.maxDiamonds || 0) >= 1000000) add('billionaire');
  if ((u.sheriffWins || 0) >= 150) add('sheriff_badge');
  if ((u.killerWins || 0) >= 150) add('murder_badge');
  if ((u.innocentWins || 0) >= 150) add('innocent_badge');
  if ((u.heroWins || 0) >= 150) add('hero_badge');
  if ((u.gameWins || 0) >= 300) add('pro_player');
  if ((u.gameWins || 0) >= 500) add('game_master');
  // Kalıcı görev çerçeveleri (dükkanda satılmaz)
  const milestoneFrames = [];
  if ((u.sheriffWins || 0) >= 200) milestoneFrames.push('frame_thorns');
  if ((u.killerWins || 0) >= 200) milestoneFrames.push('frame_inkring');
  if ((u.heroWins || 0) >= 200) milestoneFrames.push('frame_heroic');
  if (u.inventory && Array.isArray(u.inventory.frames)) {
    for (const fid of milestoneFrames) if (!u.inventory.frames.includes(fid)) u.inventory.frames.push(fid);
  }
  const friendsCount = (u.friends || []).length;
  const bfCount = bestFriendBadgeCount(u, nowTs);
  if (friendsCount >= 150 && bfCount >= 5) add('social_butterfly');
  const purchased = Math.max(0, ((u.inventory && u.inventory.frames ? u.inventory.frames.length : 0) - 1)) + Math.max(0, ((u.inventory && u.inventory.hats ? u.inventory.hats.length : 0) - 2)) + Math.max(0, ((u.inventory && u.inventory.shoes ? u.inventory.shoes.length : 0) - 1));
  if (purchased >= 5) add('fashion_icon');
  if ((u.reportedCount || 0) >= 10 || (u.blockedCount || 0) >= 10) add('red_flag');
  if ((u.reportedCount || 0) <= 2 && (u.blockedCount || 0) <= 2 && friendsCount >= 20) add('green_flag');
  if ((u.divorceCount || 0) >= 5 && (u.bestFriendRemovals || 0) >= 3 && (u.friendRemovals || 0) >= 5 && (u.reportedCount || 0) >= 3) add('chaos_creator');
  if ((u.marriageCount || 0) >= 5 && (u.divorceCount || 0) >= 5) add(gender === 'k' ? 'lovesick_girl' : 'lovesick_boy');
  if ((u.marriageCount || 0) >= 5) add('flirt_master');
  if ((u.shipCount || 0) >= 50) add('copcatan');
  if ((u.nightCount || 0) >= 20 && (u.dayCount || 0) < (u.nightCount || 0) / 2) add('night_owl');
  if (u.lastSeen && nowTs - u.lastSeen > 7 * 86400000) add('sleepyhead');
  u.badges = Array.from(earned);
  // Rozetle açılan çerçeveler (dükkanda satılmaz)
  const badgeFrames = { red_flag: 'frame_flag', game_master: 'frame_master', billionaire: 'frame_billionaire' };
  if (u.inventory && Array.isArray(u.inventory.frames)) {
    for (const bid of u.badges) {
      const fid = badgeFrames[bid];
      if (fid && !u.inventory.frames.includes(fid)) u.inventory.frames.push(fid);
    }
  }
  // Şeriflikte 400+ kazanç: şapka (cinsiyete göre)
  if (u.inventory && Array.isArray(u.inventory.hats)) {
    if ((u.sheriffWins || 0) >= 400) {
      const sid = u.gender === 'k' ? 'hat_cowboywhite' : 'hat_cowboyskull';
      if (sid && !u.inventory.hats.includes(sid)) u.inventory.hats.push(sid);
    }
    // Katillikte 400+ kazanç: Scream maskesi
    if ((u.killerWins || 0) >= 400 && !u.inventory.hats.includes('hat_screammask')) u.inventory.hats.push('hat_screammask');
  }
  // Rozetle açılan şapkalar
  const badgeHats = { rich_girl: 'hat_crownrich', rich_man: 'hat_crownrichman', red_flag: 'hat_catmask' };
  if (u.inventory && Array.isArray(u.inventory.hats)) {
    for (const bid of (u.badges || [])) {
      const hid = badgeHats[bid];
      if (hid && !u.inventory.hats.includes(hid)) u.inventory.hats.push(hid);
    }
  }
  if (u.equipped && !BADGES_BY_ID[u.equipped.badge]) u.equipped.badge = '';
}

module.exports = {
  MAX_LEVEL, weekKey, weekStartTs, CLUB_MAX, dayCount, FRAMES, SHOES, HATS, RINGS, GIFTS, UPGRADES, SKINS, COLORS, BADGES, BADGES_BY_ID, refreshBadges,
  SHOP, SHOP_BY_ID, catOf, MUSIC_TRACKS, QUEST_POOL, QUEST_BY_ID, MILESTONE_QUESTS, levelRewardFor, LEVEL_REWARD_MAX,
  defaultEquipped, defaultInventory, db, load, save, saveNow, normalizeUser, setOnChange, applyRemote,
  makeQuests, pickQuest, totalXpForLevel, levelFromXp, publicUser, findUserByUsername,
  hashPassword, createUser, userByToken, itemName, cleanBirthday, birthdayDaysUntil
};
