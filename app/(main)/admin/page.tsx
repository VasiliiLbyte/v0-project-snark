import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export const dynamic = "force-dynamic"

export default async function AdminPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card className="p-6">
        <h1 className="text-2xl font-bold text-card-foreground">Панель администратора</h1>
        <p className="mt-3 text-muted-foreground">
          Управление учётными записями, данными и содержимым портала.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Инструменты по ролям</h2>
          <p className="text-sm text-muted-foreground">Доступ к инструментам цифрового рабочего пространства.</p>
          <div>
            <Button asChild><Link href="/admin/workspace-tools">Настроить доступ</Link></Button>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Права в документах</h2>
          <p className="text-sm text-muted-foreground">Кто может читать все замечания к альбому изделий контактной сети.</p>
          <div><Button asChild><Link href="/admin/document-access">Настроить права</Link></Button></div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Замечания и предложения</h2>
          <p className="text-sm text-muted-foreground">Обращения сотрудников о работе портала.</p>
          <div>
            <Button asChild><Link href="/admin/feedback">Открыть реестр</Link></Button>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Сотрудники</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Импорт сотрудников из Excel, редактирование карточек и управление видимостью.
          </p>
          <div className="mt-4">
            <Link href="/admin/employees">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Открыть раздел</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Новости</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Создание, публикация и редактирование новостей корпоративного портала.
          </p>
          <div className="mt-4">
            <Link href="/admin/news">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Открыть раздел</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Заявки</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Список всех заявок сотрудников. Можно взять заявку в работу одной кнопкой.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/tickets">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Список заявок</Button>
            </Link>
            <Link href="/admin/support-categories">
              <Button variant="outline">Категории поддержки</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Отпуска</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Согласование заявок сотрудников на отпуск: утверждение или отклонение с комментарием.
          </p>
          <div className="mt-4">
            <Link href="/admin/vacations">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Открыть раздел</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">База знаний</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Создание и публикация статей корпоративной базы знаний с категориями и тегами.
          </p>
          <div className="mt-4">
            <Link href="/admin/knowledge">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Открыть раздел</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Подразделения</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Иерархия подразделений, руководители и контакты для справочника компании.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/departments">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Открыть раздел</Button>
            </Link>
            <Link href="/admin/structure-import">
              <Button variant="outline">Импорт из 1С</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-card-foreground">Пользователи</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Управление учётными записями: роли, логины, пароли.
          </p>
          <div className="mt-4">
            <Link href="/admin/users">
              <Button className="bg-[#16223b] hover:bg-[#16223b]/90">Открыть раздел</Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}
