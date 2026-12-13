# JARVIS Android (native wrapper)

JARVIS-এর Android অ্যাপ — ভেতরে একই JARVIS web app (girlfriend mode, avatar, memory, AI) চলবে, আর নেটিভ দিক থেকে যোগ হবে:

- **Accessibility Service** — অনুমতি দিলে অন্য অ্যাপ খোলা, স্ক্রিনে লেখা খুঁজে ট্যাপ করা, ব্যাক/হোম
- **Notification Listener** — অনুমতি দিলে সর্বশেষ ৩০টা নোটিফিকেশন পড়া
- **Foreground Service** — ব্যাকগ্রাউন্ডে চালু থাকা
- **JS Bridge** (`window.JarvisNative`) — web app থেকে নেটিভ কাজ ডাকা

## GitHub থেকে APK বানানো

1. GitHub-এ **নতুন খালি repository** বানান (example: `jarvis-android`)
2. এই ফোল্ডারের সব ফাইল push করুন:
   ```bash
   git init
   git add .
   git commit -m "JARVIS android"
   git branch -M main
   git remote add origin https://github.com/<user>/jarvis-android.git
   git push -u origin main
   ```
3. Repo → **Actions** ট্যাব → **Build APK** → সফল হলে **Artifacts** থেকে `jarvis-debug-apk.zip` ডাউনলোড করুন
4. zip থেকে `app-debug.apk` বের করে ফোনে ইনস্টল করুন (Unknown apps অনুমতি দিয়ে)

## ইনস্টলের পর

1. অ্যাপ খুলুন → উপরের **Accessibility** বাটন → JARVIS সার্ভিস চালু করুন
2. **Notifications** বাটন → JARVIS-কে নোটিফিকেশন অ্যাক্সেস দিন
3. **Service** বাটন → ব্যাকগ্রাউন্ড সার্ভিস চালু
4. ভেতরে JARVIS web app চলবে — Settings-এ API key বসালে AI-ও কাজ করবে

## সীমা

- Accessibility অনুমতি ছাড়া অন্য অ্যাপ নিয়ন্ত্রণ সম্ভব না
- Play Store-এ ডিস্ট্রিবিউট করার জন্য policy/সাইনিং আলাদা বিষয়; এটা নিজের ব্যবহারের জন্য debug APK
- Android-এর কিছু কাজ (প্রতিটি অ্যাপের ভেতরে ক্লিক) অ্যাপের নিজের সাপোর্টের উপর নির্ভর করে

## Android Studio দিয়ে বিল্ড

Android Studio-তে এই ফোল্ডার খুলে Run চাপলেই ডিভাইসে ইনস্টল হবে (SDK 35, JDK 17)।
