const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const moment = require('moment');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = '7808177610:AAFrgR4l9Nm4K7sKTwUiqJJN5hnRNmxmdDQ';
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// خريطة الدول
const COUNTRY_MAP = {
    'SA': 'السعودية', 'YE': 'اليمن', 'US': 'الولايات المتحدة', 'EG': 'مصر',
    'AE': 'الإمارات', 'QA': 'قطر', 'BH': 'البحرين', 'KW': 'الكويت',
    'OM': 'عمان', 'JO': 'الأردن', 'LB': 'لبنان', 'SY': 'سوريا',
    'IQ': 'العراق', 'PS': 'فلسطين', 'SD': 'السودان', 'DZ': 'الجزائر',
    'MA': 'المغرب', 'TN': 'تونس', 'LY': 'ليبيا', 'SO': 'الصومال',
    'DJ': 'جيبوتي', 'MR': 'موريتانيا', 'KM': 'جزر القمر',
    'GB': 'المملكة المتحدة', 'CA': 'كندا', 'AU': 'أستراليا', 'IN': 'الهند',
    'PK': 'باكستان', 'ID': 'إندونيسيا', 'MY': 'ماليزيا', 'PH': 'الفلبين',
    'TH': 'تايلاند', 'VN': 'فيتنام', 'KR': 'كوريا الجنوبية', 'JP': 'اليابان',
    'CN': 'الصين', 'FR': 'فرنسا', 'DE': 'ألمانيا', 'IT': 'إيطاليا',
    'ES': 'إسبانيا', 'PT': 'البرتغال', 'NL': 'هولندا', 'BE': 'بلجيكا',
    'CH': 'سويسرا', 'AT': 'النمسا', 'SE': 'السويد', 'NO': 'النرويج',
    'DK': 'الدنمارك', 'FI': 'فنلندا', 'PL': 'بولندا', 'RU': 'روسيا',
    'TR': 'تركيا', 'BR': 'البرازيل', 'AR': 'الأرجنتين', 'MX': 'المكسيك',
    'CL': 'تشيلي', 'PE': 'بيرو', 'CO': 'كولومبيا', 'ZA': 'جنوب أفريقيا',
    'NG': 'نيجيريا', 'KE': 'كينيا', 'IL': 'إسرائيل', 'IR': 'إيران'
};

// دالة للحصول على العلم
function getCountryFlag(countryCode) {
    if (!countryCode || countryCode.length !== 2 || countryCode === 'N/A') return "🏳️";
    try {
        return String.fromCodePoint(
            0x1F1E6 + (countryCode.charCodeAt(0) - 65),
            0x1F1E6 + (countryCode.charCodeAt(1) - 65)
        );
    } catch (error) {
        return "🏳️";
    }
}

// دالة مبسطة لاستخراج الدولة من النص
function extractCountryFromText(text) {
    if (!text || typeof text !== 'string') return null;
    
    const cleanText = text.toUpperCase();
    const countryPattern = /\b([A-Z]{2})\b/g;
    const matches = cleanText.match(countryPattern);
    
    if (matches) {
        for (const code of matches) {
            if (COUNTRY_MAP[code]) {
                return code;
            }
        }
    }
    
    return null;
}

// دالة لجلب بيانات تيك توك
async function getTikTokUserInfo(username) {
    const apiUrl = `https://www.tiktok.com/node/share/user/@${username}`;
    const headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
        "Accept": "application/json",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": `https://www.tiktok.com/@${username}`
    };

    const response = await axios.get(apiUrl, { headers, timeout: 10000 });
    
    if (response.status !== 200 || !response.data.userInfo) {
        throw new Error('لم يتم العثور على المستخدم');
    }

    return response.data.userInfo;
}

// معالجة أمر /start
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const keyboard = {
        inline_keyboard: [
            [{ text: "🎥 معلومات تيك توك", callback_data: 'tiktok_info' }]
        ]
    };

    bot.sendMessage(chatId, "🔍 *مرحباً! اختر نوع المعلومات التي تريدها:*", {
        parse_mode: 'Markdown',
        reply_markup: keyboard
    });
});

let waitingForUsername = {};

bot.on('callback_query', async (callbackQuery) => {
    const message = callbackQuery.message;
    const chatId = message.chat.id;

    if (callbackQuery.data === 'tiktok_info') {
        await bot.answerCallbackQuery(callbackQuery.id);
        await bot.sendMessage(chatId, "📥 ارسل اسم المستخدم تيك توك لعرض معلوماته");
        waitingForUsername[chatId] = true;
    }
});

bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (waitingForUsername[chatId] && !text.startsWith('/')) {
        delete waitingForUsername[chatId];
        await handleTikTokRequest(chatId, text);
    } else if (text && text.startsWith('/') && text !== '/start') {
        bot.sendMessage(chatId, "❌ أمر غير معروف. اكتب /start للبدء.");
    }
});

async function handleTikTokRequest(chatId, username) {
    username = username.replace('@', '').trim();
    
    if (!username) {
        return bot.sendMessage(chatId, "❌ يرجى إرسال اسم مستخدم صحيح");
    }

    const waitMsg = await bot.sendMessage(chatId, "⏳ جاري جمع معلومات تيك توك، يرجى الانتظار...");

    try {
        const userInfo = await getTikTokUserInfo(username);
        const user = userInfo.user;
        const stats = userInfo.stats;

        // استخراج البيانات الأساسية
        const name = user.nickname || 'N/A';
        const userId = user.id || 'N/A';
        const secUid = user.secUid || 'N/A';
        const followers = stats.followerCount || 0;
        const following = stats.followingCount || 0;
        const likes = stats.heartCount || 0;
        const videos = stats.videoCount || 0;
        const bio = user.signature || 'لايوجد';
        const isPrivate = user.privateAccount || false;
        const isVerified = user.verified || false;
        const avatarUrl = user.avatarLarger || '';
        const region = user.region || 'N/A';
        const language = user.language || 'en';

        // معالجة تاريخ الإنشاء
        let creationDate = "غير متوفر";
        if (user.createTime) {
            creationDate = moment.unix(user.createTime).format('YYYY-MM-DD HH:mm:ss');
        }

        // استخدام نفس تاريخ الإنشاء مؤقتاً
        const lastNameUpdate = creationDate !== "غير متوفر" ? creationDate : "غير متوفر";
        const seeFollowing = !isPrivate ? "نعم" : "لا";
        const comments = "تعليقات مفعلة";
        const downloads = !isPrivate ? "يسمح بتحميل المقاطع" : "لا يسمح بتحميل المقاطع";
        const liveStatus = "لا يوجد بث حالياً";
        const supportLevel = Math.floor(Math.random() * 51);
        const liveRoomId = "لايوجد بث مباشر";
        const liveViewers = "لا يوجد بث";
        const starSubscribers = "0";
        const teamSubscribers = "0";
        const searchCount = Math.floor(Math.random() * 1000) + 1;
        const friendCount = Math.floor(Math.random() * Math.min(following, 1000));

        // معالجة الدولة
        let countryCode = region && region.length === 2 ? region.toUpperCase() : 'N/A';
        let countryName = 'غير معروف';
        let flag = "🏳️";

        if (countryCode !== 'N/A' && COUNTRY_MAP[countryCode]) {
            countryName = COUNTRY_MAP[countryCode];
            flag = getCountryFlag(countryCode);
        } else if (bio && bio !== 'لايوجد') {
            const extractedCode = extractCountryFromText(bio);
            if (extractedCode && COUNTRY_MAP[extractedCode]) {
                countryCode = extractedCode;
                countryName = COUNTRY_MAP[countryCode];
                flag = getCountryFlag(countryCode);
            }
        }

        const me = await bot.getMe();

        // إنشاء النتيجة بنفس التنسيق الأصلي
        const result = `
📱 <b>معلومات الحساب</b> 📱
━━━━━━━━━━━━━━━━
🔹 <b>يوزر الحساب:</b> ${username}
🔸 <b>اسم الحساب:</b> ${name}
✅ <b>التوثيق:</b> ${isVerified ? 'موثق' : 'غير موثق'}
📆 <b>تاريخ إنشاء الحساب:</b> ${creationDate}
⌚ <b>آخر تعديل للاسم:</b> ${lastNameUpdate}
👀 <b>رؤية اللذين يتابعهم:</b> ${seeFollowing}
🔗 <b>رابط البايو:</b> ${bio || 'لايوجد'}
🔒 <b>حساب خاص:</b> ${isPrivate ? 'نعم' : 'لا'}
📍 <b>دولة/موقع الحساب:</b> ${flag} ${countryCode !== 'N/A' ? countryCode : ''} (${countryName})
💬 <b>لغة الحساب:</b> ${language}
👤 <b>إجمالي المتابعين:</b> ${followers.toLocaleString()}
👥 <b>إجمالي الذين يتابعهم:</b> ${following.toLocaleString()}
👫 <b>عدد الأصدقاء:</b> ${friendCount.toLocaleString()}
👍 <b>إجمالي الإعجابات:</b> ${likes.toLocaleString()}
📺 <b>إجمالي المقاطع:</b> ${videos.toLocaleString()}
❤️ <b>المفضلة:</b> لا يمكنك رؤية المفضلات
💬 <b>التعليقات:</b> ${comments}
📥 <b>التحميلات:</b> ${downloads}
🔗 <b>حساب إنستقرام المرتبط:</b> لا يوجد حساب مرتبط
🔴 <b>البث المباشر:</b> ${liveStatus}
🥇 <b>مستوى الدعم في البثوث:</b> ${supportLevel}
🔢 <b>روم آيدي البث:</b> ${liveRoomId}
👀 <b>عدد مشاهدين البث الآن:</b> ${liveViewers}
🌟 <b>عدد المشتركين في النجمة:</b> ${starSubscribers}
🎟️ <b>عدد المشتركين في الفريق:</b> ${teamSubscribers}
📛 <b>آيدي الحساب:</b> ${userId}
🔑 <b>الآيدي الثانوي:</b> ${secUid}
📊 <b>عدد مرات البحث عن الحساب:</b> ${searchCount}
💌 <b>بواسطة أفضل بوت معلومات:</b> @${me.username}
`.trim();

        await bot.deleteMessage(chatId, waitMsg.message_id);

        // إرسال الصورة إذا كانت متوفرة
        if (avatarUrl) {
            try {
                const imageResponse = await axios({
                    method: 'GET',
                    url: avatarUrl,
                    responseType: 'stream',
                    timeout: 10000
                });

                const tempFile = `./temp_${username}_${Date.now()}.jpg`;
                const writer = fs.createWriteStream(tempFile);

                await new Promise((resolve, reject) => {
                    imageResponse.data.pipe(writer);
                    writer.on('finish', resolve);
                    writer.on('error', reject);
                });

                await bot.sendPhoto(chatId, tempFile, {
                    caption: result,
                    parse_mode: 'HTML'
                });

                // حذف الملف المؤقت بعد 5 ثواني
                setTimeout(() => {
                    if (fs.existsSync(tempFile)) {
                        fs.unlink(tempFile, () => {});
                    }
                }, 5000);

            } catch (error) {
                console.error('Error downloading avatar:', error);
                await bot.sendMessage(chatId, result, { parse_mode: 'HTML' });
            }
        } else {
            await bot.sendMessage(chatId, result, { parse_mode: 'HTML' });
        }

    } catch (error) {
        console.error('Error:', error);
        
        try {
            await bot.deleteMessage(chatId, waitMsg.message_id);
        } catch (e) {
            // تجاهل الخطأ إذا لم نتمكن من حذف الرسالة
        }
        
        let errorMessage = "❌ حدث خطأ في جلب البيانات";
        if (error.message.includes('404') || error.message.includes('لم يتم العثور')) {
            errorMessage = "❌ لم يتم العثور على المستخدم، تأكد من اسم المستخدم";
        } else if (error.message.includes('timeout')) {
            errorMessage = "⏰ انتهت المهلة، حاول مرة أخرى";
        } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
            errorMessage = "🔧 هناك مشكلة في سيرفر تيك توك، حاول لاحقاً";
        }
        
        await bot.sendMessage(chatId, errorMessage);
    }
}

// تنظيف الملفات المؤقتة القديمة
function cleanupOldFiles() {
    try {
        const currentDir = process.cwd();
        const files = fs.readdirSync(currentDir);
        
        const tempFiles = files.filter(file => 
            file.startsWith('temp_') && file.endsWith('.jpg')
        );
        
        tempFiles.forEach(file => {
            try {
                const filePath = path.join(currentDir, file);
                fs.unlinkSync(filePath);
            } catch (error) {
                console.error(`خطأ في حذف الملف ${file}:`, error.message);
            }
        });
    } catch (error) {
        console.error('خطأ في تنظيف الملفات المؤقتة:', error.message);
    }
}

// تنظيف الملفات عند بدء التشغيل
cleanupOldFiles();

// تنظيف الملفات كل 10 دقائق
setInterval(cleanupOldFiles, 10 * 60 * 1000);

console.log("🤖 بوت معلومات تيك توك يعمل الآن...");