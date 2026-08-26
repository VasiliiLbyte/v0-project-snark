import { render, screen } from "@testing-library/react"
import { vi } from "vitest"
import { Dashboard } from "@/components/pages/dashboard"
import { EmployeeDirectory } from "@/components/pages/employee-directory"
import { Documents } from "@/components/pages/documents"
import { Profile } from "@/components/pages/profile"
import { mockPortalRepository } from "@/lib/repositories/portal-repository.mock"

// A-8: Documents использует useAuth() для ролевого гейта кнопки «Загрузить документ».
const authMock = vi.hoisted(() => ({ role: "employee" as string | null }))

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
    const data = await mockPortalRepository.getDashboardData()
    const stats = {
      kpis: [{ key: "employees", label: "Сотрудников", value: 10 }],
      tasksByStatus: [{ key: "new", label: "Новая", value: 2 }],
      headcountByDepartment: [{ key: "it", label: "IT", value: 4 }],
    }
    render(<Dashboard data={data} stats={stats} />)

    expect(
      screen.getByRole("heading", {
        name: /^(Доброй ночи|Доброе утро|Добрый день|Добрый вечер), Иван!$/,
      })
    ).toBeInTheDocument()
    expect(screen.getByText("Последние новости")).toBeInTheDocument()
  })

  it("renders employee directory", async () => {
    const data = await mockPortalRepository.getContactsData()
    render(<EmployeeDirectory data={data} />)

    expect(screen.getByText("Справочник сотрудников")).toBeInTheDocument()
    expect(screen.getByText(/Всего в организации/i)).toBeInTheDocument()
  })

  it("renders documents and profile sections", async () => {
    authMock.role = "employee"
    const documentsData = await mockPortalRepository.getDocumentsData()
    render(<Documents data={documentsData} />)
    expect(screen.getByRole("heading", { name: "Документы" })).toBeInTheDocument()

    const profileData = await mockPortalRepository.getProfileData()
    render(<Profile data={profileData} />)
    expect(screen.getByRole("heading", { name: "Петров Иван" })).toBeInTheDocument()
    expect(screen.getByText("Мой профиль")).toBeInTheDocument()
  })
})

describe("Documents upload (A-8)", () => {
  it("hides upload button for employee", async () => {
    authMock.role = "employee"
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

  it("shows upload button for hr_manager", async () => {
    authMock.role = "hr_manager"
    const documentsData = await mockPortalRepository.getDocumentsData()
    render(<Documents data={documentsData} />)
    expect(screen.getByRole("button", { name: /Загрузить документ/i })).toBeInTheDocument()
  })
})
