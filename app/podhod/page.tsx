import type { Metadata } from "next"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata: Metadata = {
  title: "Подход — Нормоконтроль",
  description: "Предметная область, сравнение способов нормоконтроля и подход сервиса.",
}

const analogues = [
  {
    title: "Чек-лист нормоконтролёра",
    checks: "Всё, что человек успевает сверить с методичкой",
    plus: "Спорный случай можно обсудить",
    minus: "В мае и июне очередь. Два сотрудника по-разному читают один и тот же пункт",
  },
  {
    title: "Шаблон Word",
    checks: "Стили, если студент ими пользуется",
    plus: "Ничего не стоит и уже лежит на сайте кафедры",
    minus: "Вставка из браузера или другого файла сбрасывает шрифт, интервал и поля",
  },
  {
    title: "Антиплагиат и Руконтекст",
    checks: "Заимствования, иногда грубую структуру файла",
    plus: "Уже подключены в вузе",
    minus: "Поля, кегль, абзац и подписи к рисункам почти не покрыты",
  },
  {
    title: "Скрипт на python-docx",
    checks: "То, что заложил автор скрипта",
    plus: "Можно повторить методичку кафедры один в один",
    minus: "Нет окна для студента. Файл уходит тому, у кого установлен скрипт",
  },
  {
    title: "Закрытый бот «проверка ГОСТ»",
    checks: "Неизвестно: правила не показаны",
    plus: "Быстрый ответ в мессенджере",
    minus: "Неопубликованная работа уходит на чужой сервер",
  },
]

export default function ApproachPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8">
      <header className="max-w-3xl">
        <p className="text-sm text-primary">Исследовательская работа</p>
        <h1 className="mt-2 font-heading text-3xl tracking-tight sm:text-4xl">
          Что проверяют сейчас и что берёт на себя сервис
        </h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          Цель — сократить трудозатраты сотрудников кафедры на проверку материалов выпускных
          квалификационных работ. Объект — сам процесс этой проверки. Предмет — возможность
          автоматизировать сверку оформления, не забирая у человека спорные случаи.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Паспорт</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-6">
            <p>
              <span className="text-muted-foreground">Тип. </span>
              Исследовательская работа.
            </p>
            <p>
              <span className="text-muted-foreground">Цель. </span>
              Сокращение трудозатрат сотрудников кафедры по проверке материалов выпускных
              квалификационных работ.
            </p>
            <p>
              <span className="text-muted-foreground">Объект. </span>
              Процесс проверки материалов выпускных квалификационных работ на соответствие
              требованиям к оформлению.
            </p>
            <p>
              <span className="text-muted-foreground">Предмет. </span>
              Возможность автоматизации этого процесса.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Задачи и где они в сервисе</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-6">
            <p>1. Разобрать, что уже применяется и где у каждого способа предел. Эта страница.</p>
            <p>
              2. Зафиксировать критерии и техническое задание. Страница{" "}
              <Link href="/trebovaniya" className="underline underline-offset-4">
                Требования
              </Link>
              .
            </p>
            <p>3. Предложить подход: профиль требований плюс разбор DOCX в браузере. Ниже.</p>
            <p>
              4. Реализовать сервис и прогнать его на контрольных файлах. Страница{" "}
              <Link href="/" className="underline underline-offset-4">
                Проверка
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </section>

      <section>
        <h2 className="font-heading text-2xl">Что есть сейчас</h2>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {analogues.map((item) => (
            <Card key={item.title} size="sm">
              <CardHeader>
                <CardTitle>{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm leading-6">
                <p>
                  <span className="text-muted-foreground">Проверяет. </span>
                  {item.checks}
                </p>
                <p>
                  <span className="text-muted-foreground">Плюс. </span>
                  {item.plus}
                </p>
                <p>
                  <span className="text-muted-foreground">Минус. </span>
                  {item.minus}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>Предлагаемый подход</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-6">
            <p>
              Требования перестают быть только текстом методички. Кафедра собирает их в профиль:
              поля в миллиметрах, шрифт, кегль, интервал, абзац, обязательные разделы. Профиль можно
              поправить, скачать и передать другой группе.
            </p>
            <p>
              Студент загружает DOCX. Сервис разбирает стили Word: значения по умолчанию, цепочку
              «основан на», прямое оформление абзаца и фрагмента. Потом относит абзацы к ролям —
              титульный лист, заголовок, основной текст, подпись, список источников — и сверяет
              только те правила, которые к роли относятся.
            </p>
            <p>
              Одинаковые расхождения схлопываются в одно замечание с примерами абзацев. Так отчёт
              читается за минуты, а не превращается в триста строк «не тот шрифт».
            </p>
            <p>
              Файл не уходит с компьютера. Для неопубликованной работы это принципиально: проверка
              оформления не должна быть ещё одной загрузкой текста на чужой сервер.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Методы</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-6">
            <p className="text-muted-foreground">
              Рабочая формулировка для пояснительной записки. Это не отчёт о законченном эксперименте
              на потоке.
            </p>
            <p>Анализ ГОСТ 7.32-2017 и типовых требований кафедр к оформлению ВКР.</p>
            <p>Сравнение ручного нормоконтроля, шаблона Word, систем поиска заимствований и локальных скриптов.</p>
            <p>Формализация критериев в машиночитаемый профиль.</p>
            <p>Прототип сервиса с проверкой на стороне браузера.</p>
            <p>
              Апробация на эталоне, на файле с заложенными отклонениями и на DOCX, который загружает
              пользователь.
            </p>
          </CardContent>
        </Card>
      </section>

      <section>
        <h2 className="font-heading text-2xl">Что сервис сознательно не делает</h2>
        <ul className="mt-4 grid gap-2 text-sm leading-6 text-muted-foreground sm:grid-cols-2">
          <li className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
            Не видит конечную вёрстку PDF и не ловит заголовок, который после печати оказался внизу страницы.
          </li>
          <li className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
            Не проверяет формулы, смысл текста и оригинальность. Для заимствований остаются Антиплагиат и Руконтекст.
          </li>
          <li className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
            Не подтверждает библиографическую запись по ГОСТ Р 7.0.100 целиком. Смотрит заголовок списка и наличие года.
          </li>
          <li className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
            Не читает старый DOC и скан. Нужен DOCX, в котором стили ещё живы.
          </li>
        </ul>
      </section>
    </main>
  )
}
