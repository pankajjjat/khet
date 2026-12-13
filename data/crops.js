/* Crop notes for the knowledge pages, in Hindi and Hinglish.
   Add a crop by appending an entry: id (crop.html?c=<id>), names, group,
   summary, four sections and its sources. */

export const CROP_GROUPS = [
  { id: "cereal", hi: "अनाज", hinglish: "Anaj · Cereals" },
  { id: "pulse", hi: "दलहन", hinglish: "Dalhan · Pulses" },
  { id: "oilseed", hi: "तिलहन", hinglish: "Tilhan · Oilseeds" },
  { id: "vegetable", hi: "सब्ज़ियाँ", hinglish: "Sabziyan · Vegetables" },
];

export const CROPS = [
  {
    id: "wheat",
    en: "Wheat",
    hi: "गेहूँ",
    hinglish: "Gehun",
    group: "cereal",
    facts: { duration: 130, seed: "40 kg/acre", spacing: "20-22 × 8-10 cm", yield: "18-22" },
    summary: {
      hi: "रबी की मुख्य फसल - बुवाई अक्टूबर-नवंबर, कटाई मार्च-अप्रैल।",
      hinglish: "Rabi ki main fasal - buwai October-November, katai March-April.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 7,
        name: { hi: "बुवाई और अंकुरण", hinglish: "Buwai aur ankuran" },
        hi: "बुवाई के बाद मिट्टी में नमी बनी रहे; 5-7 दिन में अंकुरण होता है।",
        hinglish: "Buwai ke baad mitti me nami bani rahe; 5-7 din me ankuran hota hai.",
      },
      {
        icon: "sprout", from: 7, to: 45,
        name: { hi: "कल्ले और वृद्धि", hinglish: "Kalle aur vriddhi" },
        hi: "20-25 दिन पर पहली सिंचाई करें और खरपतवार निकालें।",
        hinglish: "20-25 din par pehli sinchai karein aur kharpatwar nikaalein.",
      },
      {
        icon: "growth", from: 45, to: 75,
        name: { hi: "गांठ और बाली", hinglish: "Gaanth aur baali" },
        hi: "45 और 60-65 दिन पर सिंचाई करें; रतुआ के लक्षण देखें।",
        hinglish: "45 aur 60-65 din par sinchai karein; ratua ke lakshan dekhein.",
      },
      {
        icon: "flower", from: 75, to: 105,
        name: { hi: "फूल और दाना भरना", hinglish: "Phool aur daana bharna" },
        hi: "80-85 और 100-105 दिन पर सिंचाई; माहू और रतुआ पर नज़र रखें।",
        hinglish: "80-85 aur 100-105 din par sinchai; mahoo aur ratua par nazar rakhein.",
      },
      {
        icon: "harvest", from: 105, to: 130,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "दाना कठोर होने पर कटाई करें; 12% नमी पर भंडारण करें।",
        hinglish: "Daana kathor hone par katai karein; 12% nami par storage karein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "सिंचित खेत में नवंबर के पहले पखवाड़े तक बोएँ; असिंचित खेत में अक्टूबर के मध्य में नमी देखकर। बीज दर लगभग 40 किग्रा प्रति एकड़ (100 किग्रा/हेक्टेयर)। बुवाई से पहले बीज को कार्बेन्डाजिम या थायरम 2.5 ग्राम प्रति किग्रा से उपचारित करें। पंक्ति से पंक्ति 20-22 सेमी और पौधे से पौधा 8-10 सेमी रखें।",
        hinglish: "Sinchit khet me November ke pehle hafte tak boyein; asinchit khet me October ke madhya me nami dekh kar. Beej dar 40 kg/acre (100 kg/ha). Beej ko Carbendazim ya Thiram 2.5 g/kg se treat karein. Row-to-row 20-22 cm, plant-to-plant 8-10 cm rakhein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "प्रति हेक्टेयर 120 किग्रा नाइट्रोजन, 60 किग्रा फॉस्फोरस, 40 किग्रा पोटाश दें। आधी नाइट्रोजन बुवाई के समय और बाकी दो हिस्सों में सिंचाई के साथ। सिंचाई लगभग 20-25, 45, 60-65, 80-85, 100-105 और 115-120 दिन पर (कुल छह)। तेज़ हवा में पानी न दें।",
        hinglish: "Per hectare 120 kg N, 60 kg P, 40 kg K dein. Aadhi nitrogen buwai ke samay aur baaki do hisson me sinchai ke saath. Sinchai lagbhag 20-25, 45, 60-65, 80-85, 100-105 aur 115-120 din par (kul 6). Tez hawa me paani na dein.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "30-35 दिन पर निराई करें; खरपतवार ज़्यादा हों तो सिफारिश अनुसार खरपतवारनाशक लें। पीला रतुआ, भूरा रतुआ और गेरुआ मुख्य रोग हैं - प्रतिरोधी किस्म बोएँ और लक्षण दिखने पर प्रोपिकोनाजोल या कार्बेन्डाजिम का छिड़काव करें। दीमक और माहू पर नज़र रखें।",
        hinglish: "30-35 din par nirai karein; kharpatwar zyada ho to sifarish anusar kharpatwarnashak lein. Peela ratua, bhoora ratua aur gerua mukhya rog hain - resistant kism boyein aur lakshan dikhne par Propiconazole ya Carbendazim ka chhidkav karein. Deemak aur mahoo par nazar rakhein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "मार्च-अप्रैल में पौधा सुनहरा और दाना कठोर होने पर कटाई करें। 2-3 दिन धूप में सुखाकर थ्रेश करें। भंडारण से पहले नमी 12% से कम करें, वरना फफूंद लगेगी। बेचने से पहले मंडी भाव और एमएसपी देखें।",
        hinglish: "March-April me paudha sunhara aur daana kathor hone par katai karein. 2-3 din dhoop me sukha kar thresh karein. Storage se pehle nami 12% se kam karein, warna fungus lagega. Bechne se pehle mandi bhav aur MSP dekhein.",
      },
    ],
    sources: [
      { label: "उत्तर प्रदेश कृषि विभाग - गेहूँ", url: "https://upagripardarshi.gov.in/staticpages/rabi4-hi.aspx" },
      {
        label: "ICAR-IIWBR - Wheat Cultivation in India (PDF)",
        url: "https://iiwbr.org.in/wp-content/uploads/2023/08/EB-52-Wheat-Cultivation-in-India-Pocket-Guide.pdf",
      },
    ],
  },

  {
    id: "paddy",
    en: "Paddy",
    hi: "धान",
    hinglish: "Dhan",
    group: "cereal",
    facts: { duration: 135, seed: "10 kg/acre", spacing: "20 × 10-15 cm", yield: "20-24" },
    summary: {
      hi: "खरीफ की मुख्य फसल - नर्सरी मई-जून, रोपाई जून-जुलाई, कटाई अक्टूबर-नवंबर।",
      hinglish: "Kharif ki main fasal - nursery May-June, ropai June-July, katai October-November.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 25,
        name: { hi: "नर्सरी", hinglish: "Nursery" },
        hi: "मई-जून में नर्सरी डालें; 20-25 दिन की पौध रोपाई के लिए तैयार होती है।",
        hinglish: "May-June me nursery daalein; 20-25 din ki paudh ropai ke liye taiyar hoti hai.",
      },
      {
        icon: "sprout", from: 25, to: 55,
        name: { hi: "रोपाई और वृद्धि", hinglish: "Ropai aur vriddhi" },
        hi: "जून-जुलाई में रोपाई करें और खेत में उथला पानी रखें।",
        hinglish: "June-July me ropai karein aur khet me uthla paani rakhein.",
      },
      {
        icon: "growth", from: 55, to: 85,
        name: { hi: "कल्ले और बाली", hinglish: "Kalle aur baali" },
        hi: "खाद दें और तना छेदक व भूरा फुदका देखें।",
        hinglish: "Khad dein aur tana chhedak va bhoora phudka dekhein.",
      },
      {
        icon: "flower", from: 85, to: 110,
        name: { hi: "फूल और दाना", hinglish: "Phool aur daana" },
        hi: "फूल और बाली के समय खेत में पानी बनाए रखें।",
        hinglish: "Phool aur baali ke samay khet me paani banaye rakhein.",
      },
      {
        icon: "harvest", from: 110, to: 135,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "80% दाना पकने पर कटाई करें; 10 दिन पहले पानी निकाल दें।",
        hinglish: "80% daana pakne par katai karein; 10 din pehle paani nikaal dein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "नर्सरी मई-जून में डालें और 20-25 दिन की पौध जून-जुलाई में रोपें। रोपाई के लिए बीज दर लगभग 10 किग्रा प्रति एकड़। पंक्ति 20 सेमी, पौधा 10-15 सेमी, एक जगह 2-3 पौधे। बीज को नमक के पानी से हल्के बीज अलग करके कार्बेन्डाजिम 2 ग्राम/किग्रा से उपचारित करें।",
        hinglish: "Nursery May-June me daalein aur 20-25 din ki paudh June-July me ropein. Ropai ke liye beej dar 10 kg/acre. Row 20 cm, plant 10-15 cm, ek jagah 2-3 paudh. Beej ko namak ke paani se halke beej alag kar Carbendazim 2 g/kg se treat karein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "प्रति हेक्टेयर 100-120 किग्रा नाइट्रोजन, 50 किग्रा फॉस्फोरस, 40 किग्रा पोटाश और जस्ता दें। आधी नाइट्रोजन रोपाई के समय, बाकी कल्ले और बाली निकलते समय। खेत में 5 सेमी पानी रखें; कटाई से 10 दिन पहले पानी निकाल दें।",
        hinglish: "Per hectare 100-120 kg N, 50 kg P, 40 kg K aur zinc dein. Aadhi N ropai ke samay, baaki kalle aur baali nikalte samay. Khet me 5 cm paani rakhein; katai se 10 din pehle paani nikaal dein.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "तना छेदक, भूरा फुदका, पत्ती लपेटक मुख्य कीट हैं; झुलसा (ब्लास्ट) और जीवाणु झुलसा भी लग सकता है। रोग-रोधी किस्म चुनें और कीट दिखने पर सिफारिश अनुसार दवा दें। खेत में खरपतवार न रखें।",
        hinglish: "Tana chhedak, bhoora phudka, patti lapetak mukhya keet hain; jhulsa (blast) aur jeevanu jhulsa bhi lag sakta hai. Rog-rodhi kism chunein aur keet dikhne par sifarish anusar dawa dein. Khet me kharpatwar na rakhein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "जब 80% दाने पक जाएँ और पौधा सुनहरा हो, कटाई करें (अक्टूबर-नवंबर)। दाने में नमी 20-22% होती है - धूप में सुखाकर 12-14% करें, फिर भंडारण करें। धान का समर्थन मूल्य (MSP) और मिलिंग ग्रेड के हिसाब से भाव मिलता है।",
        hinglish: "Jab 80% daane pak jaayein aur paudha sunhara ho, katai karein (October-November). Daane me nami 20-22% hoti hai - dhoop me sukha kar 12-14% karein, phir storage. Dhan ka MSP aur milling grade ke hisaab se bhav milta hai.",
      },
    ],
    sources: [
      {
        label: "कृषि विभाग मध्य प्रदेश - धान",
        url: "https://mpkrishi.mp.gov.in/hindisite_new/krishi_capsules_dhan_New.aspx",
      },
    ],
  },

  {
    id: "maize",
    en: "Maize",
    hi: "मक्का",
    hinglish: "Makkā",
    group: "cereal",
    facts: { duration: 105, seed: "8 kg/acre", spacing: "60 × 20 cm", yield: "20-25" },
    summary: {
      hi: "खरीफ और रबी दोनों में - खरीफ में जून-जुलाई, रबी में अक्टूबर।",
      hinglish: "Kharif aur Rabi dono me - Kharif me June-July, Rabi me October.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 7,
        name: { hi: "बुवाई और अंकुरण", hinglish: "Buwai aur ankuran" },
        hi: "बुवाई के बाद नमी बनी रहे; 5-7 दिन में अंकुरण होता है।",
        hinglish: "Buwai ke baad nami bani rahe; 5-7 din me ankuran hota hai.",
      },
      {
        icon: "sprout", from: 7, to: 40,
        name: { hi: "वृद्धि", hinglish: "Vriddhi" },
        hi: "25-30 दिन पर निराई करें और पहली खाद दें।",
        hinglish: "25-30 din par nirai karein aur pehli khad dein.",
      },
      {
        icon: "growth", from: 40, to: 60,
        name: { hi: "तुड़ा और फूल", hinglish: "Tuda aur phool" },
        hi: "तुड़ा निकलते समय पानी की कमी न हो।",
        hinglish: "Tuda nikalte samay paani ki kami na ho.",
      },
      {
        icon: "flower", from: 60, to: 85,
        name: { hi: "भुट्टा भरना", hinglish: "Bhutta bharna" },
        hi: "फॉल आर्मीवर्म और तना छेदक देखें।",
        hinglish: "Fall armyworm aur tana chhedak dekhein.",
      },
      {
        icon: "harvest", from: 85, to: 105,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "छिलका सूखने पर कटाई करें; दाना 12% नमी पर भंडारण करें।",
        hinglish: "Chhilka sookhne par katai karein; daana 12% nami par storage karein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "खरीफ में जून-जुलाई और रबी में अक्टूबर में बोएँ। बीज दर लगभग 8 किग्रा प्रति एकड़। पंक्ति 60 सेमी, पौधा 20 सेमी। संकर (हाइब्रिड) किस्म चुनें और बीज को थायरम से उपचारित करें।",
        hinglish: "Kharif me June-July aur Rabi me October me boyein. Beej dar 8 kg/acre. Row 60 cm, plant 20 cm. Hybrid kism chunein aur beej ko Thiram se treat karein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "प्रति हेक्टेयर 120 किग्रा नाइट्रोजन, 60 किग्रा फॉस्फोरस, 40 किग्रा पोटाश दें। खरीफ में वर्षा पर निर्भर; रबी में 8-10 दिन के अंतर से सिंचाई करें। भुट्टा और फूल आते समय पानी सबसे ज़रूरी है।",
        hinglish: "Per hectare 120 kg N, 60 kg P, 40 kg K dein. Kharif me barish par nirbhar; Rabi me 8-10 din ke antar se sinchai karein. Bhutta aur phool aate samay paani sabse zaroori hai.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "खरपतवार के लिए 25-30 दिन पर निराई करें या एट्राज़ीन का प्रयोग करें। फॉल आर्मीवर्म, तना छेदक और पत्ती झुलसा मुख्य समस्याएँ हैं; इल्ली दिखने पर सिफारिश अनुसार कीटनाशक दें और प्रभावित पत्ते हटाएँ।",
        hinglish: "Kharpatwar ke liye 25-30 din par nirai karein ya Atrazine ka prayog karein. Fall armyworm, tana chhedak aur patti jhulsa mukhya samasya hain; illi dikhne par sifarish anusar keetnashak dein aur prabhavit patte hatayein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "भुट्टे का छिलका सूखने और दाना कठोर होने पर कटाई करें। दाने को सुखाकर नमी 12% करें और सूखी जगह भंडारण करें। पशु आहार और मंडी दोनों में माँग रहती है।",
        hinglish: "Bhutte ka chilka sookhne aur daana kathor hone par katai karein. Daane ko sukha kar nami 12% karein aur sookhi jagah storage. Pashu aahar aur mandi dono me maang rehti hai.",
      },
    ],
    sources: [
      { label: "ICAR-IIMR - मक्का", url: "https://iimr.icar.gov.in/?page_id=148" },
      {
        label: "KVK Anjaw - Maize cultivation",
        url: "https://kvkanjaw.nic.in/pages/Package/Agro/maizecultivation.html",
      },
    ],
  },

  {
    id: "gram",
    en: "Gram",
    hi: "चना",
    hinglish: "Chana",
    group: "pulse",
    facts: { duration: 120, seed: "30 kg/acre", spacing: "30 × 10 cm", yield: "8-10" },
    summary: {
      hi: "रबी की दलहन - बुवाई अक्टूबर-नवंबर, कटाई फरवरी-मार्च।",
      hinglish: "Rabi ki dalhan - buwai October-November, katai February-March.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 7,
        name: { hi: "बुवाई और अंकुरण", hinglish: "Buwai aur ankuran" },
        hi: "बीज उपचार के बाद बुवाई करें; नमी बनी रहे।",
        hinglish: "Beej upchar ke baad buwai karein; nami bani rahe.",
      },
      {
        icon: "sprout", from: 7, to: 40,
        name: { hi: "वृद्धि", hinglish: "Vriddhi" },
        hi: "30-35 दिन पर सिंचाई करें और खरपतवार निकालें।",
        hinglish: "30-35 din par sinchai karein aur kharpatwar nikaalein.",
      },
      {
        icon: "growth", from: 40, to: 65,
        name: { hi: "फूल", hinglish: "Phool" },
        hi: "फूल आते समय फली छेदक देखें।",
        hinglish: "Phool aate samay phali chhedak dekhein.",
      },
      {
        icon: "flower", from: 65, to: 100,
        name: { hi: "फली और दाना", hinglish: "Phali aur daana" },
        hi: "फली भरते समय हल्की सिंचाई करें; उकठा वाले पौधे हटाएँ।",
        hinglish: "Phali bharte samay halki sinchai karein; uktha wale paudhe hatayein.",
      },
      {
        icon: "harvest", from: 100, to: 120,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "पत्तियाँ सूखने और फली भूरी होने पर कटाई करें।",
        hinglish: "Pattiyan sookhne aur phali bhoori hone par katai karein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "अक्टूबर मध्य से नवंबर मध्य तक बोएँ। बीज दर लगभग 30 किग्रा प्रति एकड़। पंक्ति 30 सेमी, पौधा 10 सेमी। बीज को राइज़ोबियम कल्चर और उकठा से बचाव के लिए ट्राइकोडर्मा से उपचारित करें।",
        hinglish: "October madhya se November madhya tak boyein. Beej dar 30 kg/acre. Row 30 cm, plant 10 cm. Beej ko Rhizobium culture aur uktha se bachav ke liye Trichoderma se treat karein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "दलहन हवा से नाइट्रोजन लेती है, इसलिए प्रति हेक्टेयर 20 किग्रा नाइट्रोजन, 40 किग्रा फॉस्फोरस, 20 किग्रा पोटाश और 20 किग्रा गंधक दें। 30-35 दिन (शाखा बनते समय) और फली भरते समय 1-2 सिंचाई करें; ज़्यादा पानी से उकठा और फफूंद बढ़ती है।",
        hinglish: "Dalhan hawa se nitrogen leti hai, isliye per hectare 20 kg N, 40 kg P, 20 kg K aur 20 kg sulphur dein. 30-35 din (shaakha bante samay) aur phali bharte samay 1-2 sinchai karein; zyada paani se uktha aur fungus badhta hai.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "फली छेदक (इल्ली) के लिए फूल आते समय निगरानी रखें और सिफारिश अनुसार दवा दें। उकठा (विल्ट) सबसे आम रोग है - स्वस्थ बीज और ट्राइकोडर्मा से बचाव करें, रोगी पौधे हटाएँ। एक-दो निराई करें।",
        hinglish: "Phali chhedak (illi) ke liye phool aate samay nigrani rakhein aur sifarish anusar dawa dein. Uktha (wilt) sabse aam rog hai - swasth beej aur Trichoderma se bachav karein, rogi paudhe hatayein. Ek-do nirai karein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "जब पत्तियाँ सूख जाएँ और 90% फली भूरी हो जाएँ, कटाई करें। सुखाकर थ्रेश करें और नमी 10% से कम पर भंडारण करें। घरेलू दाल, बेसन और बाज़ार - तीनों के लिए बिकता है।",
        hinglish: "Jab pattiyan sookh jaayein aur 90% phali bhoori ho jaayein, katai karein. Sukha kar thresh karein aur nami 10% se kam par storage. Gharelu dal, besan aur mandi - teeno ke liye bikta hai.",
      },
    ],
    sources: [
      {
        label: "कृषि विभाग मध्य प्रदेश - चना",
        url: "https://mpkrishi.mp.gov.in/hindisite_new/krishi_capsules_Chana_New.aspx",
      },
      { label: "भारतीय दलहन अनुसंधान संस्थान", url: "https://dalhangyanmanch.res.in/faq/1" },
    ],
  },

  {
    id: "mustard",
    en: "Mustard",
    hi: "सरसों",
    hinglish: "Sarson",
    group: "oilseed",
    facts: { duration: 125, seed: "2 kg/acre", spacing: "30 × 10 cm", yield: "6-8" },
    summary: {
      hi: "रबी की तिलहन - बुवाई अक्टूबर, कटाई फरवरी-मार्च।",
      hinglish: "Rabi ki tilhan - buwai October, katai February-March.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 7,
        name: { hi: "बुवाई और अंकुरण", hinglish: "Buwai aur ankuran" },
        hi: "बुवाई के बाद नमी बनी रहे; 5-7 दिन में अंकुरण होता है।",
        hinglish: "Buwai ke baad nami bani rahe; 5-7 din me ankuran hota hai.",
      },
      {
        icon: "sprout", from: 7, to: 35,
        name: { hi: "वृद्धि", hinglish: "Vriddhi" },
        hi: "25-30 दिन पर सिंचाई और निराई करें।",
        hinglish: "25-30 din par sinchai aur nirai karein.",
      },
      {
        icon: "growth", from: 35, to: 60,
        name: { hi: "फूल", hinglish: "Phool" },
        hi: "फूल के समय सिंचाई करें; माहू पर नज़र रखें।",
        hinglish: "Phool ke samay sinchai karein; mahoo par nazar rakhein.",
      },
      {
        icon: "flower", from: 60, to: 95,
        name: { hi: "फली और दाना", hinglish: "Phali aur daana" },
        hi: "फली भरते समय पानी की कमी न हो।",
        hinglish: "Phali bharte samay paani ki kami na ho.",
      },
      {
        icon: "harvest", from: 95, to: 125,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "75% फली भूरी होने पर सुबह कटाई करें।",
        hinglish: "75% phali bhoori hone par subah katai karein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "अक्टूबर के पहले पखवाड़े में बोएँ (महीने के अंत तक देर ठीक है)। बीज दर लगभग 2 किग्रा प्रति एकड़। पंक्ति 30 सेमी, पौधा 10 सेमी। प्रतिरोधी किस्म चुनें और बीज को थायरम से उपचारित करें।",
        hinglish: "October ke pehle hafte me boyein (mahine ke ant tak der theek hai). Beej dar 2 kg/acre. Row 30 cm, plant 10 cm. Resistant kism chunein aur beej ko Thiram se treat karein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "प्रति हेक्टेयर 60 किग्रा नाइट्रोजन, 30 किग्रा फॉस्फोरस, 30 किग्रा पोटाश और 20 किग्रा गंधक दें। 25-30 दिन और फूल आते समय (55-60 दिन) दो सिंचाई करें।",
        hinglish: "Per hectare 60 kg N, 30 kg P, 30 kg K aur 20 kg sulphur dein. 25-30 din aur phool aate samay (55-60 din) do sinchai karein.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "माहू सबसे बड़ी समस्या है - पत्ती के नीचे-ऊपर देखें और शुरुआत में ही सिफारिश अनुसार दवा दें। सफेद रतुआ और अल्टरनेरिया पर नज़र रखें। एक निराई करें।",
        hinglish: "Mahoo sabse badi samasya hai - patti ke neeche-upar dekhein aur shuruaat me hi sifarish anusar dawa dein. Safed ratua aur Alternaria par nazar rakhein. Ek nirai karein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "जब 75% फली पीली-भूरी हो जाए और दाना पक जाए, सुबह के समय कटाई करें, ताकि फली झड़े नहीं। कुछ दिन सुखाकर थ्रेश करें और नमी 8% से कम पर भंडारण करें। सरसों तेल मिल और मंडी दोनों में बिकती है।",
        hinglish: "Jab 75% phali peeli-bhoori ho jaaye aur daana pak jaaye, subah ke samay katai karein, taaki phali jhade nahi. Kuch din sukha kar thresh karein aur nami 8% se kam par storage. Sarson tel mill aur mandi dono me bikti hai.",
      },
    ],
    sources: [
      {
        label: "राजस्थान सिंचाई मित्र - सरसों",
        url: "https://sinchaimitra.raj.nic.in/krishimitra/mustard.php",
      },
      { label: "ICAR - Strategies and technologies (PDF)", url: "https://icar.org.in/sites/default/files/inline-files/Strategies-and-technologies.pdf" },
    ],
  },

  {
    id: "potato",
    en: "Potato",
    hi: "आलू",
    hinglish: "Aalu",
    group: "vegetable",
    facts: { duration: 105, seed: "800-1000 kg/acre", spacing: "60 × 20 cm", yield: "80-100" },
    summary: {
      hi: "रबी की सब्ज़ी - बुवाई अक्टूबर-नवंबर, कटाई जनवरी-फरवरी।",
      hinglish: "Rabi ki sabzi - buwai October-November, katai January-February.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 10,
        name: { hi: "बुवाई और अंकुरण", hinglish: "Buwai aur ankuran" },
        hi: "कंद से 7-10 दिन में अंकुर निकलते हैं।",
        hinglish: "Kand se 7-10 din me ankur nikalte hain.",
      },
      {
        icon: "sprout", from: 10, to: 35,
        name: { hi: "वृद्धि", hinglish: "Vriddhi" },
        hi: "25-30 दिन पर मिट्टी चढ़ाएँ; 7-10 दिन पर सिंचाई करें।",
        hinglish: "25-30 din par mitti chadhayein; 7-10 din par sinchai karein.",
      },
      {
        icon: "growth", from: 35, to: 60,
        name: { hi: "कंद बनना", hinglish: "Kand banna" },
        hi: "ठंडे बादल वाले मौसम में झुलसा से बचाव करें।",
        hinglish: "Thande baadal wale mausam me jhulsa se bachav karein.",
      },
      {
        icon: "flower", from: 60, to: 85,
        name: { hi: "कंद भरना", hinglish: "Kand bharna" },
        hi: "कंद भरते समय पानी और पोटाश का ध्यान रखें।",
        hinglish: "Kand bharte samay paani aur potash ka dhyan rakhein.",
      },
      {
        icon: "harvest", from: 85, to: 105,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "पत्ते सूखने पर कटाई करें; कंद 10-15 दिन छाया में सुखाएँ।",
        hinglish: "Patte sookhne par katai karein; kand 10-15 din chhaya me sukhayein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "मैदान में अक्टूबर के अंत से नवंबर में बोएँ। बीज कंद लगभग 800-1000 किग्रा प्रति एकड़। पंक्ति 60 सेमी, कंद 20 सेमी। कटे कंद को 2-3 दिन छाया में रखकर घाव सुखाएँ।",
        hinglish: "Maidan me October ke ant se November me boyein. Beej kand 800-1000 kg/acre. Row 60 cm, kand 20 cm. Kate kand ko 2-3 din chhaya me rakh kar ghaav sukhayein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "पहले 20-25 टन गोबर खाद प्रति हेक्टेयर मिलाएँ, फिर 150 किग्रा नाइट्रोजन, 80 किग्रा फॉस्फोरस, 100 किग्रा पोटाश। 25-30 दिन पर मिट्टी चढ़ाएँ (earthing up)। 7-10 दिन के अंतर से सिंचाई करें; कंद बनते समय पानी ज़रूरी है।",
        hinglish: "Pehle 20-25 ton gobar khad per hectare milayein, phir 150 kg N, 80 kg P, 100 kg K. 25-30 din par mitti chadhayein (earthing up). 7-10 din ke antar se sinchai; kand bante samay paani zaroori.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "झुलसा (लेट ब्लाइट) सबसे बड़ा रोग है - ठंडे, बादल वाले मौसम में मैंकोज़ेब या साइमोक्सानिल का निवारक छिड़काव करें। माहू और सफेद मक्खी पर नज़र रखें। खरपतवार हटाते रहें।",
        hinglish: "Jhulsa (late blight) sabse bada rog - thande, baadal wale mausam me Mancozeb ya Cymoxanil ka nivarak chhidkav karein. Mahoo aur safed makkhi par nazar rakhein. Kharpatwar hatate rahein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "पत्ते पीले होकर सूखने पर 90-110 दिन में कटाई करें। कंद को 10-15 दिन छाया में सुखाएँ। ठंडी, अंधेरी और हवादार जगह भंडारण करें - हरे कंद विषैले (सोलेनिन) होते हैं, उन्हें न खाएँ। भाव ऊँचा हो तो बेचें।",
        hinglish: "Patte peele ho kar sookhne par 90-110 din me katai karein. Kand ko 10-15 din chhaya me sukhayein. Thandi, andheri aur hawadar jagah storage karein - hare kand zeherila (solanine) hote hain, unhe na khayein. Bhav ooncha ho to bechein.",
      },
    ],
    sources: [
      { label: "राष्ट्रीय बागवानी बोर्ड - आलू (PDF)", url: "https://nhb.gov.in/pdf/vegetable/potato/pot010.pdf" },
      {
        label: "राजस्थान कृषि अनुसंधान संस्थान दुर्गापुरा - रबी तकनीक (PDF)",
        url: "https://www.raridurgapura.org/webdata/Technology-Generated-Rabi.pdf",
      },
    ],
  },

  {
    id: "onion",
    en: "Onion",
    hi: "प्याज़",
    hinglish: "Pyaz",
    group: "vegetable",
    facts: { duration: 140, seed: "4 kg/acre", spacing: "15 × 10 cm", yield: "100-150" },
    summary: {
      hi: "रबी और खरीफ - नर्सरी से रोपाई, 100-130 दिन में कटाई।",
      hinglish: "Rabi aur kharif - nursery se ropai, 100-130 din me katai.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 45,
        name: { hi: "नर्सरी", hinglish: "Nursery" },
        hi: "अक्टूबर (रबी) या जून-जुलाई (खरीफ) में नर्सरी डालें; 6-8 हफ्ते की पौध रोपें।",
        hinglish: "October (rabi) ya June-July (kharif) me nursery daalein; 6-8 hafte ki paudh ropein.",
      },
      {
        icon: "sprout", from: 45, to: 75,
        name: { hi: "रोपाई", hinglish: "Ropai" },
        hi: "15 × 10 सेमी पर रोपाई करें और हल्की सिंचाई करें।",
        hinglish: "15 × 10 cm par ropai karein aur halki sinchai karein.",
      },
      {
        icon: "growth", from: 75, to: 100,
        name: { hi: "वृद्धि", hinglish: "Vriddhi" },
        hi: "10-12 दिन पर सिंचाई करें; थ्रिप्स देखें।",
        hinglish: "10-12 din par sinchai karein; thrips dekhein.",
      },
      {
        icon: "flower", from: 100, to: 125,
        name: { hi: "कंद बनना", hinglish: "Kand banna" },
        hi: "कंद बनते समय पानी संतुलित रखें और गंधक का असर देखें।",
        hinglish: "Kand bante samay paani santulit rakhein aur sulphur ka asar dekhein.",
      },
      {
        icon: "harvest", from: 125, to: 140,
        name: { hi: "पकना और कटाई", hinglish: "Pakna aur katai" },
        hi: "50-60% पत्ते गिरने पर कटाई करें; 10-15 दिन सुखाएँ।",
        hinglish: "50-60% patte girne par katai karein; 10-15 din sukhayein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "रबी के लिए नर्सरी अक्टूबर में, खरीफ के लिए जून-जुलाई में डालें। बीज दर लगभग 4 किग्रा प्रति एकड़। 6-8 हफ्ते की पौध रोपें - पंक्ति 15 सेमी, पौधा 10 सेमी। रोपाई से पहले खेत में गोबर खाद मिलाएँ।",
        hinglish: "Rabi ke liye nursery October me, kharif ke liye June-July me daalein. Beej dar 4 kg/acre. 6-8 hafte ki paudh ropein - row 15 cm, plant 10 cm. Ropai se pehle khet me gobar khad milayein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "प्रति हेक्टेयर 100 किग्रा नाइट्रोजन, 50 किग्रा फॉस्फोरस, 50 किग्रा पोटाश और 20-30 किग्रा गंधक दें। 10-12 दिन के अंतर से सिंचाई करें; कटाई से 15 दिन पहले पानी बंद करें।",
        hinglish: "Per hectare 100 kg N, 50 kg P, 50 kg K aur 20-30 kg sulphur dein. 10-12 din ke antar se sinchai karein; katai se 15 din pehle paani band karein.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "थ्रिप्स (छोटा कीट) और बैंगनी धब्बा मुख्य समस्याएँ हैं; खरपतवार हटाते रहें और लक्षण दिखने पर सिफारिश अनुसार दवा दें। ज़्यादा पानी से कंद सड़ता है।",
        hinglish: "Thrips (chhota keet) aur baingani dhabba mukhya samasya hain; kharpatwar hatate rahein aur lakshan dikhne par sifarish anusar dawa dein. Zyada paani se kand sadta hai.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "जब 50-60% पत्ते गिर जाएँ, कटाई करें। 10-15 दिन छाया में सुखाएँ (क्योरिंग), फिर सूखी हवादार जगह भंडारण करें। प्याज़ का भाव बहुत बदलता है - भाव देखकर बेचें।",
        hinglish: "Jab 50-60% patte gir jaayein, katai karein. 10-15 din chhaya me sukhayein (curing), phir sookhi hawadar jagah storage. Pyaz ka bhav bahut badalta hai - bhav dekh kar bechein.",
      },
    ],
    sources: [
      { label: "राष्ट्रीय बागवानी बोर्ड - प्याज़ (PDF)", url: "https://nhb.gov.in/pdf/vegetable/onion/oni011.pdf" },
      {
        label: "MANAGE - Good Agricultural Practices in Onion and Garlic (PDF)",
        url: "https://www.manage.gov.in/publications/eBooks/Good%20Agricultural%20Practices%20in%20Onion%20and%20Garlic.pdf",
      },
    ],
  },

  {
    id: "tomato",
    en: "Tomato",
    hi: "टमाटर",
    hinglish: "Tamatar",
    group: "vegetable",
    facts: { duration: 130, seed: "120 g/acre", spacing: "60 × 45 cm", yield: "150-200" },
    summary: {
      hi: "खरीफ और रबी - नर्सरी से रोपाई, 60-90 दिन में फल तोड़ना शुरू।",
      hinglish: "Kharif aur Rabi - nursery se ropai, 60-90 din me phal todna shuru.",
    },
    stages: [
      {
        icon: "seed", from: 0, to: 30,
        name: { hi: "नर्सरी", hinglish: "Nursery" },
        hi: "जून-जुलाई (खरीफ) या अक्टूबर-नवंबर (रबी) में नर्सरी; 25-30 दिन की पौध रोपें।",
        hinglish: "June-July (kharif) ya October-November (rabi) me nursery; 25-30 din ki paudh ropein.",
      },
      {
        icon: "sprout", from: 30, to: 55,
        name: { hi: "रोपाई", hinglish: "Ropai" },
        hi: "60 × 45 सेमी पर रोपाई करें; डंडी का सहारा दें।",
        hinglish: "60 × 45 cm par ropai karein; dandi ka sahara dein.",
      },
      {
        icon: "growth", from: 55, to: 75,
        name: { hi: "फूल", hinglish: "Phool" },
        hi: "फूल आते समय सिंचाई और पोषण ठीक रखें।",
        hinglish: "Phool aate samay sinchai aur poshan theek rakhein.",
      },
      {
        icon: "flower", from: 75, to: 100,
        name: { hi: "फल", hinglish: "Phal" },
        hi: "फल छेदक और लीफ कर्ल देखें; नियमित तुड़ाई करें।",
        hinglish: "Phal chhedak aur leaf curl dekhein; niyamit tudai karein.",
      },
      {
        icon: "harvest", from: 100, to: 130,
        name: { hi: "तुड़ाई", hinglish: "Tudai" },
        hi: "Breaker stage पर तोड़ें और ठंडी छाया में रखें।",
        hinglish: "Breaker stage par todein aur thandi chhaya me rakhein.",
      },
    ],
    sections: [
      {
        title: { hi: "बुवाई और बीज", hinglish: "Buwai aur beej" },
        hi: "खरीफ के लिए नर्सरी जून-जुलाई में, रबी के लिए अक्टूबर-नवंबर में डालें। बीज दर लगभग 120 ग्राम प्रति एकड़। 25-30 दिन की पौध 60 × 45 सेमी पर रोपें। सहारा देने के लिए डंडी या तार लगाएँ।",
        hinglish: "Kharif ke liye nursery June-July me, Rabi ke liye October-November me daalein. Beej dar 120 g/acre. 25-30 din ki paudh 60 × 45 cm par ropein. Sahara dene ke liye dandi ya taar lagayein.",
      },
      {
        title: { hi: "खाद और पानी", hinglish: "Khad aur paani" },
        hi: "प्रति हेक्टेयर 120 किग्रा नाइट्रोजन, 60 किग्रा फॉस्फोरस, 60 किग्रा पोटाश और गोबर खाद दें। 6-8 दिन के अंतर से सिंचाई करें; फल बनते समय पानी की कमी से फल फटते हैं।",
        hinglish: "Per hectare 120 kg N, 60 kg P, 60 kg K aur gobar khad dein. 6-8 din ke antar se sinchai karein; phal bante samay paani ki kami se phal phatte hain.",
      },
      {
        title: { hi: "निराई, कीट और रोग", hinglish: "Nirai, keet aur rog" },
        hi: "फल छेदक (इल्ली), सफेद मक्खी और पीला मरोड़ (लीफ कर्ल) मुख्य हैं; पीले धब्बे वाले पौधे हटाएँ और सिफारिश अनुसार दवा दें। झुलसा रोग भी लगता है। खरपतवार हटाते रहें।",
        hinglish: "Phal chhedak (illi), safed makkhi aur peela marod (leaf curl) mukhya hain; peele dhabbe wale paudhe hatayein aur sifarish anusar dawa dein. Jhulsa rog bhi lagta hai. Kharpatwar hatate rahein.",
      },
      {
        title: { hi: "कटाई, भंडारण और बाज़ार", hinglish: "Katai, storage aur bazaar" },
        hi: "फल थोड़ा पीला-लाल (breaker stage) होने पर तोड़ें - बाज़ार के लिए यही सही है, घर के लिए पूरा लाल। हर 2-3 दिन में तोड़ते रहें। टमाटर जल्दी खराब होता है, इसलिए जितना जल्दी बिके उतना अच्छा; ठंडी छाया में रखें।",
        hinglish: "Phal thoda peela-laal (breaker stage) hone par todein - market ke liye yahi sahi hai, ghar ke liye poora laal. Har 2-3 din me todte rahein. Tamatar jaldi kharab hota hai, isliye jitna jaldi bike utna achha; thandi chhaya me rakhein.",
      },
    ],
    sources: [
      { label: "राष्ट्रीय बागवानी बोर्ड - टमाटर (PDF)", url: "https://nhb.gov.in/pdf/vegetable/tomato/tom011.pdf" },
      {
        label: "कृषि विभाग मध्य प्रदेश - टमाटर",
        url: "https://mpkrishi.mp.gov.in/Englishsite_New/krishi_capsules_tamatar_New.aspx",
      },
    ],
  },
];
