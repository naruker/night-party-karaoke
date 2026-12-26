# Night Party อุ้ยคำอุ้ยแหล้ KARAOKE 🤘

เว็บคาราโอเกะธีมงานวัดไทยย้อนยุคสำหรับงานปีใหม่ สร้างห้องแล้วให้แขกสแกน QR เพื่อเพิ่มลิงก์ YouTube เข้าคิวได้

## เริ่มใช้งานในเครื่อง
1. ติดตั้ง Python 3.10+
2. `python -m venv .venv`
3. เปิดใช้งาน virtual environment แล้วรัน `pip install -r requirements.txt`
4. `python app.py`
5. เปิด `http://localhost:5000`

## Deploy เป็น Public URL
นำโฟลเดอร์นี้ขึ้น GitHub แล้วเชื่อมกับ Render หรือ Railway โดยตั้ง Build/Install command เป็น `pip install -r requirements.txt` และ Start command เป็น `gunicorn app:app`. ต้องใช้ HTTPS เพื่อให้มือถือสแกน QR และเปิดหน้าเว็บได้สะดวก

## ข้อควรรู้
- ไม่ใช้ YouTube Data API; ใช้ YouTube IFrame Player API สำหรับเล่นวิดีโอ
- แขกไม่ต้องล็อกอิน
- ข้อมูลห้องและคิวเก็บในหน่วยความจำของโปรเซส เหมาะสำหรับ MVP/งานปาร์ตี้หนึ่ง instance; รีสตาร์ตเซิร์ฟเวอร์แล้วห้องจะหาย และไม่ควรเปิดหลาย instance
- YouTube อาจปิดกั้นบางคลิปจากการฝังหรือ autoplay ตามข้อจำกัดของเจ้าของวิดีโอ/เบราว์เซอร์
- ก่อนใช้งานจริง ควรเพิ่มฐานข้อมูล, การป้องกันการส่งคำขอถี่, และระบบสิทธิ์ผู้ดูแล
- เครดิตโครงการต้นทาง: [WaterMusic](https://github.com/Tonwalter888/WaterMusic). WaterMusic is licensed under GPL-3.0-or-later. This starter implementation is an independent themed MVP and is not a modified copy of the upstream source.
