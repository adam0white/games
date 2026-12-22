// Know Each Other: the question bank (moved out of words.js in round 6; more.js holds round 4's rows, same format).
// The question bank. Each row: [id, kind, English, Turkish, options, traits, flags]. kind 'g' is a taste and 'w' a wish
// (both feed the cheat sheet), 'l' is just for fun. Option ids never change: kept notes (pair:notes:v1) hold them.
// Each option: [id, icon, English, Turkish, English ideas, Turkish ideas] (ideas split on ';', empty for 'l').
// traits: one letter per option for the pair profile (TRAIT below). flags: { boost: tag } comes up more often when a
// player ticked that tag; { need: tag } is asked only when both did; { grown: true } is not asked of anyone under 18.
// The prompt is neutral (it reads the same for the one answering and the one guessing); the heading above it says who.
// Round 6: five real options on every question (words.js adds "None of these" as the sixth card); the fifth option of a
// row is the round 6 one. New questions go at the end of Q; a question that is cut moves to RETIRED unchanged.
export const Q = [
  ['dinner', 'g', 'Dinner tonight?', 'Bu akşam yemekte?', [
    ['ramen', 'bowl', 'Ramen', 'Ramen', 'a ramen night out; a pair of nice noodle bowls', 'dışarıda bir ramen akşamı; iki güzel kase'],
    ['tacos', 'taco', 'Tacos', 'Taco', 'a taco night at home; a hot sauce sampler', 'evde taco akşamı; acı sos tadım seti'],
    ['pizza', 'pizza', 'Pizza', 'Pizza', 'a pizza-making class; a pizza stone', 'pizza yapma atölyesi; pizza taşı'],
    ['fresh', 'leaf', 'Something fresh', 'Hafif bir şey', 'a market morning together; a big wooden salad bowl', 'birlikte semt pazarı gezisi; büyük ahşap salata kasesi'],
    ['homely', 'pot', 'Home cooking', 'Ev yemeği', 'their favourite home dish, cooked for them; a recipe notebook', 'onun için pişirilmiş en sevdiği ev yemeği; bir tarif defteri'],
  ], 'fspqc'],
  ['weekend', 'g', 'Dream weekend?', 'Hayal gibi bir hafta sonu?', [
    ['cabin', 'cabin', 'A cabin', 'Dağ evi', 'a night in a cabin; a cedar candle', 'dağ evinde bir gece; sedir kokulu mum'],
    ['city', 'city', 'A city', 'Bir şehir', 'a city break with a museum day; a pocket city guide', 'müzeli bir şehir kaçamağı; cep boyu şehir rehberi'],
    ['beach', 'wave', 'The beach', 'Deniz kenarı', 'a seaside day trip; a really big beach towel', 'denize günübirlik kaçamak; gerçekten büyük bir plaj havlusu'],
    ['home', 'house', 'At home', 'Evde', 'a lazy home day you plan for them; soft new slippers', 'onun için planlanmış tembel bir ev günü; yumuşacık yeni terlik'],
    ['thermal', 'bath', 'A spa hotel', 'Termal otel', 'a night at a spa hotel; a day pass to a thermal bath', 'bir termal otelde bir gece; kaplıcaya günübirlik giriş'],
  ], 'cuqcq'],
  ['drink', 'g', 'Offered a drink?', 'İkram edilecek içecek?', [
    ['coffee', 'cup', 'Coffee', 'Kahve', 'a pour-over set; beans from a local roaster', 'güzel bir cezve; yerel kavurucudan çekirdek'],
    ['tea', 'teapot', 'Tea', 'Çay', 'a loose-leaf tea sampler; a pretty teapot', 'dökme çay tadım seti; şık bir çaydanlık ya da ince belli bardak takımı'],
    ['cocoa', 'mug', 'Hot chocolate', 'Sıcak çikolata', 'good drinking chocolate; a big cosy mug', 'kaliteli sıcak çikolata; kocaman bir kupa'],
    ['water', 'bottle', 'Just water', 'Sadece su', 'a really good water bottle', 'iyi bir termos su şişesi'],
    ['herbal', 'leaf', 'Herbal tea', 'Bitki çayı', 'a box of herbal teas; a mug with an infuser', 'ıhlamur ve adaçayından bir kutu; süzgeçli bir kupa'],
  ], 'bqcqq'],
  ['scent', 'g', 'Favourite smell?', 'En sevilen koku?', [
    ['forest', 'tree', 'Forest', 'Orman', 'a pine or cedar candle; a forest walk together', 'çam ya da sedir kokulu mum; birlikte orman yürüyüşü'],
    ['citrus', 'lemon', 'Citrus', 'Narenciye', 'a citrus hand cream; a bowl of fresh clementines', 'narenciyeli el kremi; bir kase taze mandalina'],
    ['vanilla', 'cake', 'Vanilla and baking', 'Vanilya ve kek', 'a vanilla candle; baking something just for them', 'vanilyalı mum; sadece onun için bir şey pişirmek'],
    ['flowers', 'flower', 'Flowers', 'Çiçek', 'a small bunch of fresh flowers; a floral soap', 'küçük bir demet taze çiçek; çiçek kokulu sabun'],
    ['seaair', 'wave', 'Sea air', 'Deniz havası', 'a day by the sea; a sea-salt candle', 'deniz kenarında bir gün; deniz tuzu kokulu mum'],
  ], 'bpcqu'],
  ['colour', 'g', 'Colour family?', 'Hangi renkler?', [
    ['warm', 'swatchWarm', 'Warm reds', 'Sıcak kırmızılar', 'a scarf in rust or red; a warm red mug', 'kiremit ya da kırmızı bir atkı; sıcak kırmızı bir kupa'],
    ['blue', 'swatchBlue', 'Cool blues', 'Serin maviler', 'something in deep blue; a blue ceramic cup', 'koyu mavi bir şey; mavi seramik fincan'],
    ['earth', 'swatchGreen', 'Earthy greens', 'Toprak yeşilleri', 'a sage-green throw; a houseplant', 'adaçayı yeşili bir koltuk şalı; bir saksı bitkisi'],
    ['mono', 'swatchMono', 'Black and white', 'Siyah beyaz', 'a sleek black notebook; something simple and well made', 'şık siyah bir defter; sade ve iyi yapılmış bir şey'],
    ['pinks', 'flower', 'Pinks and purples', 'Pembeler ve morlar', 'something in lilac or dusty pink; a bunch of lavender', 'lila ya da pudra pembesi bir şey; bir demet lavanta'],
  ], 'sqcup'],
  ['treat', 'g', 'Small treat?', 'Küçük bir keyif?', [
    ['choc', 'choc', 'Chocolate', 'Çikolata', 'a bar of really good chocolate; a chocolate tasting', 'çok iyi bir tablet çikolata; çikolata tadımı'],
    ['pastry', 'croissant', 'A pastry', 'Hamur işi', 'a breakfast of fresh pastries; a bakery morning', 'sabah fırından sıcak poğaça ve simit; mahalle fırınında bir sabah'],
    ['fruit', 'cherry', 'Fruit', 'Meyve', 'a box of the best fruit in season', 'mevsimin en güzel meyvelerinden bir kutu'],
    ['salty', 'pretzel', 'Something salty', 'Tuzlu bir şey', 'a box of fancy crisps and nuts', 'kuruyemişçiden seçme bir paket'],
    ['goodcoffee', 'cup', 'A coffee out', 'Dışarıda bir kahve', 'a coffee at their favourite café, your treat', 'en sevdiği kafede senden bir kahve'],
  ], 'cfqps'],
  ['hobby', 'g', 'A hobby to try?', 'Denenecek bir hobi?', [
    ['pottery', 'vase', 'Pottery', 'Seramik', 'a pottery class for two', 'iki kişilik seramik atölyesi'],
    ['climb', 'mountain', 'Climbing', 'Tırmanış', 'a taster session at a climbing gym', 'tırmanış salonunda deneme dersi'],
    ['paint', 'brush', 'Painting', 'Resim', 'a watercolour starter set', 'sulu boya başlangıç seti'],
    ['dance', 'note', 'Dancing', 'Dans', 'a dance class together', 'birlikte dans dersi'],
    ['gardening', 'sprout', 'Gardening', 'Bahçe işleri', 'a balcony planter and seeds', 'balkon için saksı ve tohum'],
  ], 'mbmsq'],
  ['drive', 'g', 'Music for a long drive?', 'Uzun yolda müzik?', [
    ['singalong', 'mic', 'Sing-along hits', 'Hep bir ağızdan', 'a karaoke night; a playlist you make for them', 'karaoke gecesi; onun için hazırladığın bir çalma listesi'],
    ['podcast', 'headphones', 'A podcast', 'Podcast', 'good headphones; a long walk with a podcast', 'iyi bir kulaklık; podcast eşliğinde uzun yürüyüş'],
    ['calm', 'note', 'Calm music', 'Sakin müzik', 'a calm concert evening; a little speaker', 'sakin bir konser akşamı; küçük bir hoparlör'],
    ['quiet', 'cloud', 'Quiet, please', 'Sessizlik lütfen', 'a quiet day with no plans at all', 'hiç planı olmayan sakin bir gün'],
    ['newfinds', 'globe', 'New discoveries', 'Yeni keşifler', 'a playlist of new music picked for them', 'onun için seçilmiş yeni şarkılardan bir liste'],
  ], 'suqqu'],
  ['saturday', 'g', 'A free Saturday?', 'Boş bir cumartesi?', [
    ['sleep', 'bed', 'Sleep in', 'Geç kalkmak', 'breakfast in bed; a silk sleep mask', 'yatakta kahvaltı; ipek uyku maskesi'],
    ['outside', 'boot', 'Get outside', 'Dışarı çıkmak', 'a day hike you plan; warm walking socks', 'senin planladığın bir doğa yürüyüşü; sıcak yürüyüş çorabı'],
    ['friends', 'people', 'See friends', 'Arkadaşlarla buluşmak', 'having their friends over for dinner', 'arkadaşlarını yemeğe çağırmak'],
    ['project', 'hammer', 'A project', 'Bir projeyle uğraşmak', 'a tool or supply for their current project', 'şu anki projesi için bir alet ya da malzeme'],
    ['shops', 'city', 'Wander the shops', 'Çarşı pazar gezmek', 'a slow morning at a market together; a coffee stop on the way', 'birlikte ağır ağır bir çarşı gezmesi; yolda bir kahve molası'],
  ], 'cbsmu'],
  ['luxury', 'w', 'A little luxury, rarely bought?', 'Pek kıyılmayan küçük bir lüks?', [
    ['socks', 'sock', 'Really nice socks', 'Çok güzel çoraplar', 'a few pairs of really nice socks', 'birkaç çift çok güzel çorap'],
    ['massage', 'hands', 'A massage', 'Masaj', 'a massage booking; a massage from you at home', 'hamamda kese köpük ve masaj; evde senden bir masaj'],
    ['bouquet', 'flower', 'Fresh flowers', 'Taze çiçek', 'flowers for no reason at all', 'hiçbir sebep yokken çiçek'],
    ['pen', 'pen', 'A beautiful pen', 'Güzel bir kalem', 'a really good pen; a leather notebook', 'çok iyi bir kalem; deri kaplı defter'],
    ['perfume', 'drop', 'A good perfume', 'Güzel bir parfüm', 'a small bottle of the scent they always test', 'hep denediği kokudan küçük bir şişe'],
  ], 'cqsmb'],
  ['book', 'g', 'Reading tonight?', 'Bu akşam ne okunur?', [
    ['mystery', 'magnifier', 'A mystery', 'Polisiye', 'a new mystery novel; a murder-mystery puzzle box', 'yeni bir polisiye roman; gizem çözmeli kutu oyunu'],
    ['scifi', 'rocket', 'Science fiction', 'Bilimkurgu', 'a sci-fi classic; a planetarium visit', 'klasik bir bilimkurgu; planetaryum ziyareti'],
    ['true', 'book', 'Real stories', 'Gerçek hikâyeler', 'a memoir by someone they admire', 'hayran olduğu birinin anıları'],
    ['comics', 'bubble', 'Comics', 'Çizgi roman', 'a graphic novel; a trip to a comic shop', 'bir çizgi roman; çizgi roman dükkânı gezisi'],
    ['novel', 'heart', 'A gripping novel', 'Sürükleyici bir roman', 'the novel everyone is talking about; a bookshop date', 'herkesin konuştuğu roman; kitapçıda bir buluşma'],
  ], 'puumc'],
  ['movie', 'g', 'Film night?', 'Film gecesi?', [
    ['comedy', 'smile', 'A comedy', 'Komedi', 'tickets to a comedy show', 'bir stand-up gösterisine bilet'],
    ['thriller', 'bolt', 'A thriller', 'Gerilim', 'an escape room for two', 'iki kişilik kaçış odası'],
    ['animated', 'star', 'Animation', 'Animasyon', 'an art book from a favourite animated film', 'sevdiği bir animasyon filminin sanat kitabı'],
    ['docu', 'globe', 'A documentary', 'Belgesel', 'a museum or exhibition day', 'bir müze ya da sergi günü'],
    ['romance', 'heart', 'A romance', 'Romantik film', 'an open-air cinema evening; their favourite film with their favourite snacks', 'açık hava sinemasında bir akşam; en sevdiği film, en sevdiği atıştırmalıklarla'],
  ], 'pbmuc'],
  ['kitchen', 'g', 'Happiest in the kitchen?', 'Mutfakta en keyiflisi?', [
    ['bake', 'cake', 'Baking', 'Fırında bir şeyler', 'a baking class; a good cake tin', 'pasta yapım atölyesi; iyi bir kek kalıbı'],
    ['spicy', 'chili', 'Something spicy', 'Acılı bir şey', 'a chilli and spice set; a spice market visit', 'pul biber ve baharat seti; baharat çarşısı gezisi'],
    ['soup', 'pot', 'Soups and stews', 'Çorba ve güveç', 'a heavy cast-iron pot', 'ağır bir döküm tencere'],
    ['order', 'phone', 'Ordering in', 'Dışarıdan sipariş', 'dinner from their favourite place, delivered', 'en sevdiği yerden eve yemek'],
    ['grill', 'fork', 'On the grill', 'Mangal başında', 'a barbecue day you set up; good grill tongs', 'senin kurduğun bir mangal günü; iyi bir mangal maşası'],
  ], 'mbcps'],
  ['plants', 'g', 'Plants at home?', 'Evde bitki?', [
    ['jungle', 'leaf', 'A jungle', 'Orman gibi', 'a new plant for the collection', 'koleksiyona yeni bir bitki'],
    ['cactus', 'cactus', 'One brave cactus', 'Tek bir cesur kaktüs', 'a funny little cactus in a nice pot', 'güzel saksıda komik küçük bir kaktüs'],
    ['herbs', 'sprout', 'Kitchen herbs', 'Mutfak yeşillikleri', 'a windowsill herb kit', 'pencere önü için fesleğen ve nane seti'],
    ['dried', 'vase', 'Dried flowers only', 'Sadece kuru çiçek', 'a bunch of dried flowers that never wilt', 'hiç solmayan bir demet kuru çiçek'],
    ['cut', 'flower', 'Flowers in a vase', 'Vazoda taze çiçek', 'fresh flowers every other week; a simple vase', 'iki haftada bir taze çiçek; sade bir vazo'],
  ], 'mpfqc'],
  ['comfy', 'g', 'Comfiest outfit?', 'En rahat kıyafet?', [
    ['hoodie', 'hoodie', 'A hoodie', 'Kapüşonlu', 'a soft hoodie in their colour', 'sevdiği renkte yumuşak bir kapüşonlu'],
    ['pjs', 'moon', 'Pyjamas', 'Pijama', 'a really nice pyjama set', 'çok güzel bir pijama takımı'],
    ['blanket', 'blanket', 'Wrapped in a blanket', 'Battaniyeye sarılı', 'a heavy knitted blanket', 'kalın örgü bir battaniye'],
    ['dressed', 'star', 'Dressed up', 'Şık giyinmiş', 'a reason to dress up: a nice dinner out', 'şık giyinmek için bir sebep: güzel bir akşam yemeği'],
    ['jeans', 'swatchBlue', 'Jeans and a T-shirt', 'Kot ve tişört', 'a plain T-shirt in really good cotton', 'çok iyi pamuktan düz bir tişört'],
  ], 'cccsq'],
  ['sport', 'g', 'Sport, to watch or play?', 'İzlemek ya da yapmak: hangi spor?', [
    ['football', 'ball', 'Football', 'Futbol', 'tickets to a match', 'tuttuğu takımın maçına bilet'],
    ['racket', 'racket', 'Racket sports', 'Raket sporları', 'a court booking for two', 'iki kişilik kort rezervasyonu'],
    ['yoga', 'lotus', 'Yoga', 'Yoga', 'a good yoga mat; a class together', 'iyi bir yoga matı; birlikte bir ders'],
    ['sofa', 'sofa', 'Not a sports person', 'Sporla arası yok', 'a cosy sofa day with snacks', 'atıştırmalıklı rahat bir kanepe günü'],
    ['swim', 'wave', 'Swimming', 'Yüzme', 'a swim together; good goggles', 'birlikte yüzmeye gitmek; iyi bir yüzücü gözlüğü'],
  ], 'sbqcb'],
  ['trip', 'g', 'Next trip?', 'Sıradaki gezi?', [
    ['mountains', 'mountain', 'Mountains', 'Dağlar', 'a mountain weekend', 'dağda bir hafta sonu'],
    ['foodtrip', 'fork', 'A food trip', 'Lezzet gezisi', 'a food tour in a new town', 'yeni bir şehirde lezzet turu'],
    ['oldtown', 'column', 'Old towns', 'Eski şehirler', 'a walking tour of an old town', 'eski bir şehirde yürüyüş turu'],
    ['road', 'car', 'A road trip', 'Arabayla uzun yol', 'a road-trip kit: snacks and a playlist', 'yol seti: atıştırmalık ve çalma listesi'],
    ['sunsea', 'sun', 'Sun and sea', 'Deniz, kum, güneş', 'a seaside weekend; a good beach bag', 'deniz kenarında bir hafta sonu; iyi bir plaj çantası'],
  ], 'bfupq'],
  ['morning', 'g', 'Best start to the day?', 'Güne en güzel başlangıç?', [
    ['coffeefirst', 'cup', 'Coffee first', 'Önce kahve', 'a beautiful morning mug', 'güzel bir sabah kupası'],
    ['run', 'shoe', 'A run', 'Koşu', 'good running socks; a fun run together', 'iyi koşu çorabı; birlikte bir halk koşusu'],
    ['slow', 'croissant', 'A slow breakfast', 'Uzun bir kahvaltı', 'a long breakfast out together', 'birlikte dışarıda serpme kahvaltı'],
    ['read', 'paper', 'Reading', 'Bir şeyler okumak', 'a magazine subscription', 'bir dergi aboneliği'],
    ['shower', 'drop', 'A hot shower', 'Sıcak bir duş', 'a fluffy new towel; a shower gel that smells amazing', 'yumuşacık yeni bir havlu; harika kokan bir duş jeli'],
  ], 'bbcuc'],
  ['gamenight', 'g', 'Game night?', 'Oyun gecesi?', [
    ['board', 'dice', 'A board game', 'Kutu oyunu', 'a new board game for two', 'iki kişilik yeni bir kutu oyunu'],
    ['cards', 'cards', 'Cards', 'İskambil', 'a beautiful deck of cards', 'çok güzel bir iskambil destesi'],
    ['video', 'gamepad', 'Video games', 'Video oyunu', 'the game they keep looking at', 'gözünü dikip durduğu oyun'],
    ['puzzle', 'puzzle', 'A jigsaw', 'Yapboz', 'a 1000-piece jigsaw', '1000 parçalık bir yapboz'],
    ['charades', 'people', 'Charades', 'Sessiz sinema', 'a charades night with friends', 'arkadaşlarla sessiz sinema gecesi'],
  ], 'sspqs'],
  ['selfcare', 'g', 'Self-care?', 'Kendini şımartmak için?', [
    ['bath', 'bath', 'A long bath', 'Uzun bir banyo', 'bath salts; an evening bath you run for them', 'banyo tuzu; onun için hazırladığın akşam banyosu'],
    ['walk', 'boot', 'A walk', 'Yürüyüş', 'a new walking route together', 'birlikte yeni bir yürüyüş rotası'],
    ['skin', 'drop', 'Skincare', 'Cilt bakımı', 'a face mask set; a good hand cream', 'yüz maskesi seti; iyi bir el kremi'],
    ['nap', 'moon', 'A nap', 'Kestirmek', 'a soft eye mask; an afternoon they can nap', 'yumuşak bir uyku maskesi; rahatça uyuyabileceği bir öğleden sonra'],
    ['haircut', 'star', 'A fresh haircut', 'Kuaför ya da berber', 'a booking at their favourite salon or barber', 'en sevdiği kuaförde ya da berberde bir randevu'],
  ], 'cbqcs'],
  ['dessert', 'g', 'Dessert?', 'Tatlı?', [
    ['icecream', 'icecream', 'Ice cream', 'Dondurma', 'a trip to the best ice cream in town', 'şehrin en iyi dondurmacısına gitmek'],
    ['cake', 'cake', 'Cake', 'Pasta', 'a slice from a fancy bakery', 'iyi bir pastaneden bir dilim'],
    ['baklava', 'diamond', 'Baklava', 'Baklava', 'a box of fresh baklava', 'bir kutu taze baklava'],
    ['berries', 'cherry', 'Fresh fruit', 'Taze meyve', 'a bowl of perfect strawberries', 'bir kase kusursuz çilek'],
    ['pudding', 'bowl', 'Milk pudding', 'Sütlü tatlı', 'a rice pudding from a proper pudding shop', 'iyi bir muhallebiciden fırın sütlaç'],
  ], 'psfqc'],
  ['cafe', 'g', 'The perfect café?', 'İdeal kafe?', [
    ['cosy', 'lamp', 'Cosy and quiet', 'Sıcak ve sessiz', 'a slow afternoon in a cosy café', 'sıcak bir kafede ağır bir öğleden sonra'],
    ['bookcafe', 'book', 'Full of books', 'Kitap dolu', 'an afternoon in a bookshop café', 'kitapçı kafede bir öğleden sonra'],
    ['garden', 'leaf', 'A garden', 'Bahçeli', 'breakfast in a garden café', 'bahçeli bir kafede kahvaltı'],
    ['busy', 'people', 'Busy and loud', 'Kalabalık ve canlı', 'a lively market or food hall evening', 'kalabalık bir çarşıda sokak lezzetleri akşamı'],
    ['view', 'mountain', 'With a view', 'Manzaralı', 'tea somewhere with a view; a sunset coffee', 'manzaralı bir yerde çay; gün batımında bir kahve'],
  ], 'cuqsu'],
  ['learn', 'g', 'Something to learn?', 'Öğrenilecek bir şey?', [
    ['language', 'bubble', 'A language', 'Bir dil', 'a course; a trip where they can use it', 'bir kurs; o dili kullanabileceği bir gezi'],
    ['instrument', 'guitar', 'An instrument', 'Bir enstrüman', 'a first lesson on an instrument', 'bir enstrümanda ilk ders'],
    ['cuisine', 'pot', 'A new cuisine', 'Yeni bir mutfak', 'a cookbook from that cuisine', 'o mutfaktan bir yemek kitabı'],
    ['knit', 'yarn', 'Knitting', 'Örgü', 'a beginner knitting kit', 'yeni başlayanlar için örgü seti'],
    ['chess', 'puzzle', 'Chess', 'Satranç', 'a wooden chess set; a game together every week', 'ahşap bir satranç takımı; her hafta birlikte bir oyun'],
  ], 'umfmu'],
  ['animal', 'g', 'Favourite animal?', 'En sevilen hayvan?', [
    ['cat', 'cat', 'Cats', 'Kediler', 'a cat-shaped mug; a visit to a cat café', 'kedi biçiminde kupa; kedili bir kafeye gitmek'],
    ['dog', 'dog', 'Dogs', 'Köpekler', 'a day out with a friend’s dog; a dog print', 'bir arkadaşın köpeğiyle gezinti; köpek baskılı bir şey'],
    ['bird', 'bird', 'Birds', 'Kuşlar', 'a bird feeder for the window; binoculars', 'pencere için kuş yemliği; dürbün'],
    ['fish', 'fish', 'Sea life', 'Deniz canlıları', 'an aquarium visit', 'akvaryum ziyareti'],
    ['wild', 'tree', 'Forest animals', 'Orman hayvanları', 'a day at a nature park; a wildlife documentary night', 'doğa parkında bir gün; yaban hayatı belgeseli gecesi'],
  ], 'csqub'],
  ['season', 'g', 'Favourite season?', 'En sevilen mevsim?', [
    ['spring', 'flower', 'Spring', 'İlkbahar', 'a spring picnic', 'bahar pikniği'],
    ['summer', 'sun', 'Summer', 'Yaz', 'a long summer evening outdoors', 'açık havada uzun bir yaz akşamı'],
    ['autumn', 'leaf', 'Autumn', 'Sonbahar', 'an autumn walk with roasted chestnuts', 'kestane eşliğinde sonbahar yürüyüşü'],
    ['winter', 'snow', 'Winter', 'Kış', 'warm gloves; a snowy day out', 'sıcak eldiven; karlı bir gün gezintisi'],
    ['between', 'cloud', 'When seasons turn', 'Mevsim geçişleri', 'a walk on the first day of the new season; a light jacket for in-between weather', 'yeni mevsimin ilk gününde bir yürüyüş; mevsimlik ince bir ceket'],
  ], 'pscqu'],
  ['photos', 'g', 'When it comes to photos?', 'Konu fotoğraf olunca?', [
    ['framed', 'frame', 'Printed and framed', 'Basılı ve çerçeveli', 'a framed photo of the two of you', 'ikinizin çerçeveli bir fotoğrafı'],
    ['onphone', 'phone', 'On the phone', 'Telefonda', 'a photo book made from their phone', 'telefonundaki fotoğraflardan bir albüm'],
    ['camera', 'camera', 'A real camera', 'Fotoğraf makinesiyle', 'a film camera and a roll of film', 'analog fotoğraf makinesi ve bir rulo film'],
    ['live', 'eye', 'Just live it', 'Anı yaşamak', 'a day out with both phones away', 'telefonların kenara konduğu bir gün'],
    ['album', 'book', 'In an album', 'Albümde', 'a photo album with the first pages filled in', 'ilk sayfaları doldurulmuş bir fotoğraf albümü'],
  ], 'cpmbc'],
  // wishes: things they would love and rarely buy, small pleasures, the kind of surprise that lands (kind 'w')
  ['nevertreat', 'w', 'Longed for, but never bought?', 'Çok istenen ama hiç alınmayan?', [
    ['headphones', 'headphones', 'Great headphones', 'Harika bir kulaklık', 'really good headphones', 'çok iyi bir kulaklık'],
    ['knit', 'hoodie', 'A soft knit jumper', 'Yumuşacık bir kazak', 'a soft merino or cashmere jumper', 'yumuşacık bir merinos ya da kaşmir kazak'],
    ['watch', 'clock', 'A good watch', 'İyi bir saat', 'a simple, well-made watch', 'sade ve iyi yapılmış bir kol saati'],
    ['bag', 'suitcase', 'A really good bag', 'Çok iyi bir çanta', 'a well-made everyday bag', 'her gün taşınacak sağlam, güzel bir çanta'],
    ['shades', 'sun', 'Good sunglasses', 'İyi bir güneş gözlüğü', 'well-made sunglasses in a classic shape', 'klasik biçimli, kaliteli bir güneş gözlüğü'],
  ], 'mcucb'],
  ['surprise', 'w', 'Best small surprise?', 'En güzel küçük sürpriz?', [
    ['note', 'paper', 'A note in a pocket', 'Cepte bir not', 'a handwritten note hidden where they will find it', 'bulacağı bir yere saklanmış el yazısı bir not'],
    ['breakfast', 'croissant', 'Breakfast in bed', 'Yatağa kahvaltı', 'breakfast in bed on an ordinary day', 'sıradan bir günde yatakta kahvaltı'],
    ['flowers', 'flower', 'Flowers, no reason', 'Sebepsiz çiçek', 'a few stems from the market, for no reason', 'pazardan birkaç dal çiçek, hiç sebep yokken'],
    ['plan', 'calendar', 'A whole day planned', 'Planlanmış bir gün', 'a whole day planned: they just turn up', 'baştan sona planlanmış bir gün: o sadece gelsin'],
    ['song', 'note', 'A song sent over', 'Gönderilen bir şarkı', 'a song that made you think of them, sent mid-day', 'gün ortasında gönderilen, onu hatırlatan bir şarkı'],
  ], 'qcsbp'],
  ['dayoff', 'w', 'A whole free day, alone?', 'Tek başına koca bir boş gün?', [
    ['spa', 'drop', 'A spa day', 'Spa günü', 'a spa or hamam day', 'bir spa ya da hamam günü'],
    ['adventure', 'mountain', 'An adventure', 'Bir macera', 'a day trip somewhere new', 'yeni bir yere günübirlik kaçamak'],
    ['films', 'bed', 'Bed and films', 'Yatak ve film', 'a film marathon with their favourite snacks', 'en sevdiği atıştırmalıklarla film maratonu'],
    ['make', 'brush', 'Making something', 'Bir şey yapmak', 'supplies for the project they keep putting off', 'hep ertelediği proje için malzeme'],
    ['bookday', 'book', 'Lost in a book', 'Kitaba gömülmek', 'a new book and a day with nothing asked of them', 'yeni bir kitap ve ondan hiçbir şey istenmeyen bir gün'],
  ], 'qbcmu'],
  ['upgrade', 'w', 'One everyday thing to upgrade?', 'Yenilenmesi gereken gündelik bir şey?', [
    ['pillow', 'bed', 'The pillow', 'Yastık', 'a really good pillow', 'çok iyi bir yastık'],
    ['mug', 'mug', 'The mug', 'Kupa', 'a handmade ceramic mug', 'el yapımı seramik bir kupa'],
    ['backpack', 'suitcase', 'The bag', 'Çanta', 'a sturdy, good-looking backpack', 'sağlam ve şık bir sırt çantası'],
    ['shoes', 'shoe', 'The shoes', 'Ayakkabı', 'comfortable shoes they actually like', 'gerçekten sevdiği rahat ayakkabılar'],
    ['wallet', 'cards', 'The wallet', 'Cüzdan', 'a slim, well-made wallet', 'ince, iyi yapılmış bir cüzdan'],
  ], 'ccubq'],
  ['thingorday', 'w', 'A treat: a thing or a day?', 'Bir jest: bir eşya mı, bir gün mü?', [
    ['thing', 'star', 'A thing to keep', 'Saklanacak bir eşya', 'something small and lasting to keep', 'saklayabileceği küçük, kalıcı bir şey'],
    ['day', 'calendar', 'A day out', 'Dışarıda bir gün', 'tickets for a date already in the diary', 'takvime şimdiden yazılmış bir gün için bilet'],
    ['made', 'heart', 'Something handmade', 'El yapımı bir şey', 'something you made yourself', 'kendi ellerinle yaptığın bir şey'],
    ['time', 'hands', 'Just time together', 'Sadece birlikte zaman', 'an evening with both phones away', 'iki telefonun da kenara konduğu bir akşam'],
    ['tasty', 'fork', 'Something tasty', 'Lezzetli bir şey', 'a box of their favourite sweets or savouries', 'en sevdiği tatlı ya da tuzlulardan bir kutu'],
  ], 'ubmsf'],
  ['collect', 'w', 'Could always own one more…', 'Bir tane daha olsa fena olmaz…', [
    ['mugs', 'mug', 'Mugs', 'Kupa', 'a mug from a local potter', 'yerel bir seramikçiden kupa'],
    ['books', 'book', 'Books', 'Kitap', 'a book from their wish list', 'okumak istediği listeden bir kitap'],
    ['plantsc', 'sprout', 'Plants', 'Bitki', 'a new plant for the windowsill', 'pencere önü için yeni bir bitki'],
    ['pins', 'star', 'Stickers and pins', 'Rozet ve çıkartma', 'a few enamel pins or stickers', 'birkaç rozet ya da çıkartma'],
    ['notebooks', 'pen', 'Notebooks', 'Defter', 'a notebook too nice to leave in the shop', 'dükkânda bırakılamayacak kadar güzel bir defter'],
  ], 'cummm'],
  ['wear', 'w', 'Something new to wear?', 'Gardıroba yeni bir şey?', [
    ['scarf', 'blanket', 'A soft scarf', 'Yumuşak bir atkı', 'a soft scarf in their colour', 'sevdiği renkte yumuşak bir atkı'],
    ['trainers', 'shoe', 'Trainers', 'Spor ayakkabı', 'the trainers they keep looking at', 'gözünü dikip durduğu spor ayakkabılar'],
    ['jewel', 'diamond', 'Small jewellery', 'Küçük bir takı', 'a small, simple piece of jewellery', 'küçük, sade bir takı'],
    ['hat', 'sun', 'A hat', 'Bir şapka', 'a good hat for the season', 'mevsime uygun güzel bir şapka'],
    ['shirt', 'star', 'A crisp shirt', 'Şık bir gömlek', 'a shirt in a fabric that feels good', 'kumaşı güzel bir gömlek'],
  ], 'cbspq'],
  ['kitchenwish', 'w', 'Kitchen wish?', 'Mutfakta bir dilek?', [
    ['knife', 'fork', 'A sharp knife', 'Keskin bir bıçak', 'a really good chef’s knife', 'çok iyi bir şef bıçağı'],
    ['pan', 'pot', 'A heavy pan', 'Ağır bir tava', 'a cast-iron pan', 'döküm bir tava'],
    ['spices', 'chili', 'Rare spices', 'Nadir baharatlar', 'spices from a spice market', 'baharat çarşısından seçme baharatlar'],
    ['gadget', 'bolt', 'A fun gadget', 'Eğlenceli bir alet', 'a fun gadget, like a pasta maker', 'makarna makinesi gibi eğlenceli bir alet'],
    ['cookbook', 'book', 'A cookbook', 'Yemek kitabı', 'a cookbook from a cuisine they love', 'sevdiği bir mutfaktan yemek kitabı'],
  ], 'fcbpu', { boost: 'cooks' }],
  ['travelkit', 'w', 'A must on every trip…', 'Her yolculukta lazım olan…', [
    ['neck', 'bed', 'A neck pillow', 'Boyun yastığı', 'a good travel pillow', 'iyi bir boyun yastığı'],
    ['journal', 'book', 'A travel journal', 'Gezi defteri', 'a travel journal and a good pen', 'bir gezi defteri ve güzel bir kalem'],
    ['photobook', 'camera', 'Lots of photos', 'Bol bol fotoğraf', 'a printed photo book of the last trip', 'son gezinin fotoğraflarından basılı bir albüm'],
    ['roadsnacks', 'pretzel', 'Snacks', 'Atıştırmalık', 'a bag of snacks from home for the road', 'yol için evden bir paket atıştırmalık'],
    ['earbuds', 'headphones', 'Good headphones', 'İyi bir kulaklık', 'earbuds for the road; a playlist for the journey', 'yol için kulak içi kulaklık; yolculuk için bir çalma listesi'],
  ], 'cumfq', { boost: 'travels' }],
  // tastes that come up more often for some players, and a few asked only when both players ticked the same detail
  ['outdoorkit', 'g', 'Outdoors must-have?', 'Doğada olmazsa olmaz?', [
    ['flask', 'bottle', 'A warm flask', 'Sıcak bir termos', 'a steel flask', 'çelik bir termos'],
    ['hammock', 'tree', 'A hammock', 'Hamak', 'a light hammock', 'hafif bir hamak'],
    ['boots', 'boot', 'Good boots', 'İyi botlar', 'warm, waterproof socks', 'sıcak, su geçirmez çoraplar'],
    ['binoculars', 'eye', 'Binoculars', 'Dürbün', 'small binoculars', 'küçük bir dürbün'],
    ['rug', 'blanket', 'A picnic blanket', 'Piknik örtüsü', 'a waterproof picnic blanket', 'su geçirmez bir piknik örtüsü'],
  ], 'cqbus', { boost: 'outdoors' }],
  ['makekit', 'g', 'Making something starts with…', 'Bir şey yaparken ilk uzanılan…', [
    ['sketch', 'pen', 'A sketchbook', 'Eskiz defteri', 'a nice sketchbook and pens', 'güzel bir eskiz defteri ve kalemler'],
    ['clay', 'vase', 'Clay', 'Kil', 'air-dry clay and tools', 'kendiliğinden kuruyan kil ve aletleri'],
    ['photowalk', 'camera', 'A camera', 'Fotoğraf makinesi', 'a photo walk together', 'birlikte bir fotoğraf yürüyüşü'],
    ['yarn', 'yarn', 'Yarn', 'Yün', 'beautiful yarn', 'çok güzel bir yumak yün'],
    ['wood', 'hammer', 'Tools and wood', 'Alet ve ahşap', 'a small carving knife set; a block of good wood', 'küçük bir oyma bıçağı seti; güzel bir ahşap parçası'],
  ], 'mmbcm', { boost: 'creative' }],
  ['afterwork', 'g', 'After a long week?', 'Uzun bir haftanın sonunda?', [
    ['takeaway', 'phone', 'Takeaway', 'Paket yemek', 'their favourite takeaway, ordered for them', 'en sevdiği yerden, onun için sipariş edilmiş yemek'],
    ['hotbath', 'bath', 'A hot bath', 'Sıcak bir banyo', 'bath salts and an evening with no chores', 'banyo tuzu ve hiç iş yapılmayan bir akşam'],
    ['nightout', 'people', 'A night out', 'Dışarıda bir gece', 'a night out you arrange', 'senin ayarladığın bir gece dışarıda'],
    ['noplans', 'sofa', 'Sofa, no plans', 'Kanepe, plan yok', 'a blanket and a quiet night in', 'bir battaniye ve sakin bir ev akşamı'],
    ['workout', 'shoe', 'Sport or the gym', 'Spor ya da salon', 'a class pass for a sport they like; a new gym towel', 'sevdiği bir spor için ders bileti; yeni bir spor havlusu'],
  ], 'fqscb', { boost: 'works', grown: true }],
  ['live', 'g', 'A night out to see…', 'Akşam dışarıda ne izlenir?', [
    ['concert', 'mic', 'A concert', 'Konser', 'tickets to an artist they love', 'sevdiği bir sanatçının konserine bilet'],
    ['theatre', 'star', 'Theatre', 'Tiyatro', 'theatre tickets', 'tiyatro bileti'],
    ['standup', 'smile', 'Stand-up', 'Stand-up', 'a stand-up comedy night', 'bir stand-up gecesi'],
    ['match', 'ball', 'A match', 'Bir maç', 'tickets to a match', 'bir maça bilet'],
    ['cinema', 'eye', 'A film', 'Sinema', 'cinema tickets and their favourite snack', 'sinema bileti ve en sevdiği atıştırmalık'],
  ], 'smpsc'],
  ['studybreak', 'g', 'Best study break?', 'En iyi ders molası?', [
    ['coffee', 'cup', 'A coffee run', 'Kahve molası', 'a prepaid card for the café near where they study', 'ders çalıştığı yere yakın kafede önceden ödenmiş kahveler'],
    ['snacks', 'choc', 'Snacks', 'Atıştırmalık', 'an exam-week box of snacks', 'sınav haftası için bir kutu atıştırmalık'],
    ['walk', 'shoe', 'A walk', 'Yürüyüş', 'a walk together; you plan the route', 'birlikte yürüyüş; rotayı sen planla'],
    ['nap', 'moon', 'A nap', 'Kestirmek', 'a sleep mask and earplugs', 'uyku maskesi ve kulak tıkacı'],
    ['chat', 'bubble', 'A quick chat', 'İki çift laf etmek', 'a call in their break, just to chat', 'molasında sırf sohbet için bir arama'],
  ], 'bfbcs', { need: 'student' }],
  ['kidsasleep', 'g', 'The kids are asleep. Now…', 'Çocuklar uyudu. Şimdi…', [
    ['film', 'star', 'A film', 'Film', 'a film night: you pick, they rest', 'film gecesi: sen seç, o dinlensin'],
    ['sleep', 'bed', 'Sleep', 'Uyku', 'a morning off: you take the early shift', 'bir sabah izni: erken nöbeti sen al'],
    ['talk', 'bubble', 'A real talk', 'Doya doya sohbet', 'a babysitter and a dinner out', 'bir bakıcı ve dışarıda bir akşam yemeği'],
    ['tea', 'teapot', 'Quiet tea', 'Sessizce çay', 'a quiet hour with tea and a book', 'çay ve kitapla sessiz bir saat'],
    ['nibble', 'choc', 'A snack in peace', 'Rahat rahat atıştırmak', 'a hidden stash of their favourite treats', 'sevdiği atıştırmalıklardan gizli bir zula'],
  ], 'pcsqf', { need: 'parent' }],
  ['petspoil', 'g', 'The pet deserves…', 'Evdeki patili hak ediyor…', [
    ['toy', 'ball', 'A new toy', 'Yeni bir oyuncak', 'a new toy for their pet', 'patili dostu için yeni bir oyuncak'],
    ['petbed', 'bed', 'A cosy bed', 'Rahat bir yatak', 'a cosy pet bed', 'rahat bir evcil hayvan yatağı'],
    ['treats', 'heart', 'Treats', 'Ödül mamaları', 'fancy treats for their pet', 'patili dostu için özel ödül mamaları'],
    ['portrait', 'frame', 'A portrait', 'Bir portre', 'a drawn portrait of their pet', 'evcil hayvanının çizilmiş bir portresi'],
    ['outing', 'boot', 'A long outing', 'Uzun bir gezme', 'a long walk or play session you take over', 'senin üstlendiğin uzun bir gezme ya da oyun saati'],
  ], 'pcfmb', { need: 'pets' }],
  // just for fun
  ['power', 'l', 'Superpower?', 'Süper güç?', [
    ['fly', 'bird', 'Flying', 'Uçmak'], ['invisible', 'eye', 'Invisibility', 'Görünmezlik'], ['time', 'clock', 'Stopping time', 'Zamanı durdurmak'], ['teleport', 'star', 'Teleporting', 'Işınlanmak'], ['minds', 'bubble', 'Mind reading', 'Zihin okumak'],
  ], 'bpqbu'],
  ['alarm', 'l', 'The alarm rings…', 'Alarm çalınca…', [
    ['up', 'sun', 'Up at once', 'Hemen kalkmak'], ['snooze', 'clock', 'Snooze, once', 'Bir kez ertelemek'], ['snoozes', 'moon', 'Snooze, many times', 'Defalarca ertelemek'], ['what', 'question', 'What alarm?', 'Ne alarmı?'], ['before', 'eye', 'Awake before it', 'Alarmdan önce uyanmak'],
  ], 'bccpq'],
  ['lost', 'l', 'Lost in a new city?', 'Yeni bir şehirde kaybolunca?', [
    ['map', 'map', 'Map app', 'Haritaya bakmak'], ['ask', 'bubble', 'Ask someone', 'Birine sormak'], ['wander', 'shoe', 'Just wander', 'Öylesine dolaşmak'], ['panic', 'bolt', 'Mild panic', 'Hafif panik'], ['crowd', 'people', 'Follow the crowd', 'Kalabalığı izlemek'],
  ], 'usbps'],
  ['karaoke', 'l', 'At karaoke?', 'Karaokede?', [
    ['centre', 'mic', 'Front and centre', 'Sahnenin ortasında'], ['duet', 'people', 'Duets only', 'Sadece düet'], ['cheer', 'hands', 'Cheering', 'Alkış tutmak'], ['hide', 'eye', 'Hiding', 'Saklanmak'], ['picker', 'note', 'Picking the songs', 'Şarkıları seçmek'],
  ], 'sspqm'],
  ['pineapple', 'l', 'Pineapple on pizza?', 'Pizzada ananas?', [
    ['love', 'heart', 'Love it', 'Bayıla bayıla'], ['never', 'cross', 'Never', 'Asla'], ['try', 'question', 'Would try it', 'Bir denenir'], ['whatever', 'smile', 'Don’t mind', 'Fark etmez'], ['pickoff', 'hands', 'Pick it off', 'Ayıklayıp yemek'],
  ], 'bqucp'],
  ['packing', 'l', 'Packing for a trip?', 'Valiz hazırlarken?', [
    ['early', 'calendar', 'A week early', 'Bir hafta önceden'], ['night', 'moon', 'The night before', 'Önceki gece'], ['minutes', 'clock', 'Ten minutes before', 'On dakika kala'], ['all', 'suitcase', 'The whole wardrobe', 'Bütün dolap'], ['light', 'bottle', 'One small bag', 'Tek küçük çanta'],
  ], 'uqbcq'],
  ['texting', 'l', 'Texting style?', 'Mesajlaşma tarzı?', [
    ['emoji', 'smile', 'Emoji', 'Emoji'], ['voice', 'mic', 'Voice notes', 'Sesli mesaj'], ['essay', 'paper', 'Long paragraphs', 'Uzun paragraflar'], ['one', 'bubble', 'One word', 'Tek kelime'], ['gifs', 'star', 'GIFs and stickers', 'GIF ve çıkartma'],
  ], 'psuqp'],
  ['queue', 'l', 'In a long queue?', 'Uzun bir kuyrukta?', [
    ['chat', 'bubble', 'Chat to strangers', 'Sohbete başlamak'], ['scroll', 'phone', 'Phone out', 'Telefona dalmak'], ['watch', 'eye', 'People-watch', 'İnsanları izlemek'], ['leave', 'shoe', 'Leave', 'Çıkıp gitmek'], ['dream', 'cloud', 'Daydream', 'Hayale dalmak'],
  ], 'spubq'],
  ['boardstyle', 'l', 'At a board game?', 'Kutu oyununda?', [
    ['win', 'star', 'Here to win', 'Tek hedef kazanmak'], ['rules', 'book', 'Reading the rules', 'Kuralları okumak'], ['snacks', 'pretzel', 'Here for snacks', 'Asıl amaç atıştırmak'], ['chaos', 'bolt', 'Pure chaos', 'Tam bir kaos'], ['peace', 'hands', 'Keeping the peace', 'Ortamı yatıştırmak'],
  ], 'bufpc'],
  ['sleeppose', 'l', 'Sleeping style?', 'Uyku tarzı?', [
    ['starfish', 'star', 'Starfish', 'Deniz yıldızı'], ['curl', 'moon', 'Curled up', 'Kıvrılarak'], ['burrito', 'blanket', 'Blanket burrito', 'Battaniye dürümü'], ['edge', 'bed', 'On the very edge', 'Yatağın en ucunda'], ['hug', 'heart', 'Hugging a pillow', 'Yastığa sarılarak'],
  ], 'pccqc'],
  ['temp', 'l', 'The room should be…', 'Oda nasıl olmalı?', [
    ['warm', 'sun', 'Warm', 'Sıcak'], ['cool', 'snow', 'Cool', 'Serin'], ['window', 'house', 'Window open', 'Pencere açık'], ['layers', 'blanket', 'Three blankets', 'Üç kat battaniye'], ['fan', 'cloud', 'Fan on', 'Vantilatör açık'],
  ], 'cqbcp', { ordered: true }],
  ['filmtalk', 'l', 'During a film?', 'Film izlerken?', [
    ['silent', 'cross', 'Total silence', 'Tam sessizlik'], ['comments', 'bubble', 'Running commentary', 'Sürekli yorum'], ['phone', 'phone', 'Phone in hand', 'Elde telefon'], ['asleep', 'moon', 'Asleep by the middle', 'Yarısında uyuyakalmak'], ['guess', 'magnifier', 'Guessing the ending', 'Sonunu tahmin etmek'],
  ], 'qspcu'],
  ['roadrole', 'l', 'Role on a road trip?', 'Yol gezisindeki rol?', [
    ['driver', 'car', 'Driver', 'Şoför'], ['dj', 'note', 'DJ', 'DJ'], ['navigator', 'map', 'Navigator', 'Yol tarifçisi'], ['snackkeeper', 'pretzel', 'Snack keeper', 'Atıştırmalık sorumlusu'], ['sleeper', 'moon', 'Asleep in the back', 'Arkada uyuyan'],
  ], 'bsufc'],
  ['holiday', 'l', 'On holiday?', 'Tatilde?', [
    ['planned', 'calendar', 'Every hour planned', 'Her saat planlı'], ['free', 'sun', 'No plan at all', 'Hiç plan yok'], ['museums', 'column', 'All the museums', 'Bütün müzeler'], ['eat', 'fork', 'Eat everything', 'Her şeyi tatmak'], ['beachday', 'wave', 'Beach, all day', 'Sabahtan akşama plaj'],
  ], 'uqufc'],
  ['dancefloor', 'l', 'On the dance floor?', 'Dans pistinde?', [
    ['first', 'star', 'First one on', 'Piste ilk çıkan'], ['pulled', 'hands', 'Pulled on', 'Zorla kaldırılan'], ['watching', 'eye', 'Watching', 'Kenardan izleyen'], ['buffet', 'fork', 'At the buffet', 'Büfenin başında'], ['lastoff', 'moon', 'Last one off', 'Pistten son inen'],
  ], 'spqfb'],
  ['lastslice', 'l', 'The last slice?', 'Son dilim?', [
    ['take', 'pizza', 'Grab it', 'Hemen kapmak'], ['split', 'heart', 'Split it', 'Paylaşmak'], ['offer', 'hands', 'Offer it', 'İkram etmek'], ['sneak', 'moon', 'Later, in secret', 'Sonra, gizlice'], ['full', 'smile', 'Too full anyway', 'Zaten yer kalmadı'],
  ], 'bscpq'],
  // round 6: new questions (new ones always go here, at the end)
  ['downpour', 'l', 'Caught in the rain?', 'Yağmura yakalanınca?', [
    ['run', 'shoe', 'Run for it', 'Koşmak'], ['stroll', 'boot', 'Walk on, slowly', 'Aheste yürümek'], ['shelter', 'house', 'Wait it out', 'Saçak altında beklemek'], ['brolly', 'cloud', 'Umbrella ready', 'Şemsiye hep çantada'], ['splash', 'drop', 'Splash in puddles', 'Sulara basa basa'],
  ], 'bqcup'],
  ['subscribe', 'w', 'A subscription to enjoy?', 'Keyifli bir abonelik?', [
    ['music', 'headphones', 'Music', 'Müzik', 'three months of their music app, on you', 'müzik uygulamasına üç aylık üyelik'],
    ['films', 'eye', 'Films and series', 'Film ve dizi', 'a few months of a streaming service they lack', 'onda olmayan bir dizi platformuna birkaç aylık üyelik'],
    ['magazine', 'paper', 'A magazine', 'Bir dergi', 'a magazine on their favourite subject, posted monthly', 'sevdiği konuda, her ay kapıya gelen bir dergi'],
    ['beans', 'cup', 'Coffee or tea', 'Kahve ya da çay', 'fresh coffee or tea delivered each month', 'her ay kapıya gelen taze kahve ya da çay'],
    ['blooms', 'flower', 'Fresh flowers', 'Taze çiçek', 'a small bunch of flowers every month', 'her ay küçük bir demet çiçek'],
  ], 'spufc'],
  ['flowerbunch', 'g', 'A bunch of flowers?', 'Bir demet çiçek?', [
    ['tulips', 'flower', 'Tulips', 'Lale', 'a bunch of tulips in season; tulip bulbs for a pot', 'mevsiminde bir demet lale; saksı için lale soğanı'],
    ['roses', 'heart', 'Roses', 'Gül', 'a few garden roses instead of a dozen red ones', 'bir düzine kırmızı yerine birkaç dal bahçe gülü'],
    ['daisies', 'sun', 'Daisies', 'Papatya', 'a cheerful bunch of daisies', 'neşeli bir demet papatya'],
    ['wild', 'leaf', 'Wildflowers', 'Kır çiçekleri', 'a loose bunch of wildflowers; a walk to pick some', 'dağınık bir demet kır çiçeği; çiçek toplamalı bir yürüyüş'],
    ['potted', 'sprout', 'One in a pot', 'Saksıda olsun', 'a flowering plant in a pot', 'saksıda çiçek açan bir bitki'],
  ], 'pscuq'],
  ['chocbar', 'g', 'A bar of chocolate?', 'Bir tablet çikolata?', [
    ['dark', 'choc', 'Dark', 'Bitter', 'a bar of single-origin dark chocolate', 'tek kökenli bir bitter çikolata'],
    ['milk', 'mug', 'Milk', 'Sütlü', 'a big bar of really creamy milk chocolate', 'kocaman, bol sütlü bir çikolata'],
    ['white', 'snow', 'White', 'Beyaz', 'white chocolate with berries', 'meyveli beyaz çikolata'],
    ['nutty', 'sprout', 'With nuts', 'Fındıklı, fıstıklı', 'a bar packed with whole hazelnuts; a jar of pistachio spread', 'bütün fındıklı bir tablet; bir kavanoz fıstık ezmesi'],
    ['filled', 'diamond', 'Filled', 'Dolgulu', 'a small box of filled chocolates', 'küçük bir kutu dolgulu çikolata'],
  ], 'bcpfs'],
  ['scoop', 'g', 'Ice cream flavour?', 'Dondurmada hangi çeşit?', [
    ['chocolate', 'choc', 'Chocolate', 'Çikolatalı', 'a tub of the best chocolate ice cream', 'en iyisinden bir kutu çikolatalı dondurma'],
    ['lemon', 'lemon', 'Lemon', 'Limonlu', 'a lemon sorbet on a hot day', 'sıcak bir günde limonlu dondurma'],
    ['pistachio', 'leaf', 'Pistachio', 'Fıstıklı', 'a pistachio cone from a proper ice cream shop', 'iyi bir dondurmacıdan fıstıklı külah'],
    ['strawberry', 'cherry', 'Strawberry', 'Çilekli', 'strawberry ice cream with fresh strawberries', 'taze çilek eşliğinde çilekli dondurma'],
    ['plain', 'icecream', 'Vanilla or plain', 'Sade (kaymaklı)', 'proper vanilla ice cream, the thick kind', 'bıçakla kesilen cinsten sade dondurma'],
  ], 'cqupf'],
  ['supermarket', 'l', 'In the supermarket?', 'Markette?', [
    ['list', 'paper', 'Sticking to the list', 'Listeye sadık'], ['aisles', 'map', 'Every single aisle', 'Reyon reyon gezmek'], ['dash', 'bolt', 'In and out in five', 'Beş dakikada gir çık'], ['snacks', 'choc', 'Straight to snacks', 'Önce abur cubur'], ['samples', 'fork', 'Hunting for samples', 'Tadımlık peşinde'],
  ], 'qubfp'],
  ['spider', 'l', 'A spider in the room?', 'Odada bir örümcek?', [
    ['release', 'hands', 'Catch and release', 'Yakalayıp salmak'], ['help', 'bubble', 'Call for help', 'Yardım çağırmak'], ['ignore', 'smile', 'Let it stay', 'Orada kalsın'], ['flee', 'shoe', 'Leave the room', 'Odayı terk etmek'], ['name', 'heart', 'Give it a name', 'İsim takmak'],
  ], 'bsqcp'],
];

// Retired questions (round 6): no longer drawn, kept so kept notes and old lab records still resolve their option ids.
// Same row format, rows unchanged from the day they were cut. An id here is never reused for a new question.
export const RETIRED = [
  // cut 2026-12-04: a chore, and "Later" could start a real argument
  ['dishes', 'l', 'Doing the dishes?', 'Bulaşık yıkarken?', [
    ['music', 'note', 'With music', 'Müzikle'], ['fast', 'bolt', 'As a speed run', 'Rekor denemesi gibi'], ['later', 'clock', 'Later', 'Sonra'], ['soak', 'drop', 'Soaking forever', 'Suda bekler, bekler…'],
  ], 'pbcp'],
  // cut 2026-12-04 (from more.js): the same answers as planday, dayoff and surprise
  ['spoilday', 'w', 'Spoiled for a day, they’d want…', 'Bir günlüğüne şımartılsa…', [
    ['bedbreakfast', 'bed', 'Breakfast in bed', 'Yatakta kahvaltı', 'breakfast in bed with fresh flowers', 'taze çiçekli bir yatak kahvaltısı'],
    ['nochores', 'hands', 'No chores at all', 'Hiç ev işi yok', 'a day where every chore is done for them', 'bütün ev işlerinin onun yerine yapıldığı bir gün'],
    ['adventure', 'rocket', 'An adventure', 'Bir macera', 'a surprise outing they know nothing about', 'hiçbir şey bilmediği sürpriz bir gezi'],
    ['pamper', 'drop', 'Pampering', 'Bakım ve masaj', 'a hammam or spa visit', 'hamam ya da spa ziyareti'],
  ], 'ccbq'],
];
