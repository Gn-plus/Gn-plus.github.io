# Writing a course

One course is one level, written whole. All courses look the same because nobody writes a page: you write data, `src/les.txt` draws it.
Never put the content in this repository, it is public. It goes straight into the database.

## The index, the same for every language and level
8 units and an exam. Every unit has the same five lessons: الكلمات · القواعد · المحادثة · القراءة · اختبار الوحدة.
| | A1 | A2 | B1 |
|---|---|---|---|
| 1 | Hallo! (greeting, who I am) | Verhuizen (moving, neighbours) | Wie ben jij? (character, talents) |
| 2 | Op school (class, numbers, days) | Mijn stad (city, services) | Relaties (family, conflict) |
| 3 | Mijn huis (rooms, furniture, family) | Kinderen en vrije tijd | Nieuws en media |
| 4 | Eten en boodschappen | Winkelen en klachten | Klant en service (complaints) |
| 5 | Mijn werk | Solliciteren | Werken in een callcenter |
| 6 | Mijn dag (time, routine) | Op reis | Opleiding en toekomst |
| 7 | Op weg (transport, directions) | Afspraken en telefoon | Geld en contracten |
| 8 | Gezond (body, doctor) | Gezondheid en gevoel | Samenleving en mening |
Titles are in the language of the course, "Thema 1: Hallo!" (German: "Thema 1: Hallo!", "Thema 2: In der Schule" and so on).

## The rules
- Own sentences and texts. Never copy from Taal Compleet, KleurRijker or any other book.
- Explanations in plain Egyptian Arabic. Only words and grammar of that level or below. Learners will work in call centers: let that show where it fits.
- **The right answer always stands first**; the page shuffles. Exactly one answer may be right. No answer twice in a question.
- Articles in the word itself (`de tafel`). Every example sentence contains the word.

## One unit
```
{"t":"Thema 1: Hallo!","goals":["…",3-4],
 "words":[["de naam","الاسم","Mijn naam is Sara.","اسمي سارة."], 20 of them],
 "grammar":[{"t":"title in Arabic","say":["…"],"table":[["head","head"],["",""]],"ex":[["sentence","ترجمة"],3-4],"do":[["Ik ___ Sara.",["ben","bent","is"],"why, Arabic"],4]}, 2 or 3 of them],
 "talk":{"t":"title","who":["Sara","Tom"],"lines":[[0,"…","ترجمة"], 10-12],"say":[["ما يقال بالعربي","the sentence"],5]},
 "read":{"t":"title","text":[["sentence","ترجمة"],8-10],"ask":[["question",["right","wrong","wrong"],"why"],5]},
 "test":[["question",["right","wrong","wrong"],"topic, Arabic, short"],14]}
```
## Putting it in
Supabase connector, project `lygloqbpqlwxtdopxlwq`, `execute_sql`, one unit at a time, then the exam:
```
select app.put_unit('nl-a2', '{"title":"هولندي A2 كامل","lang":"nl","level":"A2","about":"…"}', 1, $gn${ …unit… }$gn$);
select app.put_exam('nl-a2');
```
The key is language and level. A new course is closed: the owner reads it and opens it himself, and chooses the days on the page of the course ("مواعيد الفتح"). Doing a unit again replaces it and keeps the work of the students.
Then check: `select f.path, l.data from public.lessons l join public.files f on f.id = l.file_id where f.path like 'gn/nl-a2/%'` into a file, and `node tools/course.mjs <that file>`; correct what it names.
Do nothing else in that database, and never open a course.
