import { render, screen } from "@testing-library/react"
import { vi } from "vitest"
import { Dashboard } from "@/components/pages/dashboard"
import { EmployeeDirectory } from "@/components/pages/employee-directory"
import { Documents } from "@/components/pages/documents"
import { Profile } from "@/components/pages/profile"
import { mockPortalRepository } from "@/lib/repositories/portal-repository.mock"

// A-8: Documents использует useAuth() для ролевого гейта кнопки «Загрузить документ».
const authMock = vi.hoisted(() => ({ role: "department_head" as string | null }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/documents",
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: null,
    role: authMock.role,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}))

describe("Home smoke", () => {
  it("renders dashboard content", async () => {
    const [news, colleagues] = await Promise.all([
      mockPortalRepository.getNewsList(), mockPortalRepository.getContactsData(),
    ])
    render(<Dashboard news={news.items} colleagues={colleagues.employees.slice(0, 2)} tools={[
      { title: "Замечания цеха", href: "/workspace/shop-remarks", context: "Цех", duties: [], activeCount: 2 },
    ]} activeFeedback={null} />)

    expect(screen.getByRole("heading", { name: "Главная" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Последние новости" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Коллеги" })).toBeInTheDocument()
    expect(screen.getAllByText("В офисе")).toHaveLength(2)
    expect(screen.getByRole("link", { name: "Справочник" })).toHaveAttribute("href", "/contacts")
    expect(screen.getByRole("link", { name: /Замечания цеха 2 активные задачи/ })).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Замечания и предложения" })).not.toBeInTheDocument()
    expect(screen.queryByText("Штат по отделам")).not.toBeInTheDocument()
  })

  it("keeps the feedback register link when there are no active items", () => {
    render(<Dashboard news={[]} colleagues={[]} tools={[]} activeFeedback={[]} />)

    expect(screen.getByText("Активных обращений нет.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Все обращения" })).toHaveAttribute("href", "/admin/feedback")
  })

  it("renders employee directory", async () => {
    const data = await mockPortalRepository.getContactsData()
    render(<EmployeeDirectory data={data} />)

    expect(screen.getByText("Справочник сотрудников")).toBeInTheDocument()
    expect(screen.getByText(/Всего в организации/i)).toBeInTheDocument()
  })

  it("renders documents and profile sections", async () => {
    authMock.role = null
    const documentsData = await mockPortalRepository.getDocumentsData()
    render(<Documents data={documentsData} />)
    expect(screen.getByRole("heading", { name: "Документы" })).toBeInTheDocument()

    const profileData = await mockPortalRepository.getProfileData()
    render(<Profile data={profileData} />)
    expect(screen.getByRole("heading", { name: "Петров Иван" })).toBeInTheDocument()
    expect(screen.getByText("Мой профиль")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Отпуск$/ })).not.toBeInTheDocument()
  })
})

describe("Documents upload (A-8)", () => {
  it("hides upload button without a session", async () => {
    authMock.role = null
    const documentsData = await mockPortalRepository.getDocumentsData()
    render(<Documents data={documentsData} />)
    expect(
      screen.queryByRole("button", { name: /Загрузить документ/i })
    ).not.toBeInTheDocument()
  })

  it("shows upload button for admin", async () => {
    authMock.role = "admin"
    const documentsData = await mockPortalRepository.getDocumentsData()
    render(<Documents data={documentsData} />)
    expect(screen.getByRole("button", { name: /Загрузить документ/i })).toBeInTheDocument()
  })

  it("shows upload button for department_head", async () => {
    authMock.role = "department_head"
    const documentsData = await mockPortalRepository.getDocumentsData()
    render(<Documents data={documentsData} />)
    expect(screen.getByRole("button", { name: /Загрузить документ/i })).toBeInTheDocument()
  })
})
