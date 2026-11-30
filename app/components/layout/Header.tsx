"use client";

import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";

interface HeaderProps {
  onLogout: () => void;
}

const NAV = [
  { href: "/", label: "Cooking" },
  { href: "/recipes", label: "Recipes" },
  { href: "/weekly-planner", label: "Weekly Planner", shortLabel: "Planner" },
];

export const Header = ({ onLogout }: HeaderProps) => {
  const pathname = usePathname();

  return (
    <div className="fixed left-0 right-0 top-0 z-50 flex h-12 items-center justify-between bg-white px-2 sm:px-6">
      <div className="flex items-center gap-8">
        {/* On phones the nav is the whole bar; the name comes back from sm up. */}
        <Link href="/" className="hidden font-sans text-lg font-bold hover:text-gray-600 sm:block">
          itadakimasu
        </Link>
        <nav className="flex items-center">
          {NAV.map(({ href, label, shortLabel }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`flex h-12 items-center border-b-2 px-3 text-sm sm:px-6 ${
                pathname === href
                  ? "border-black font-semibold"
                  : "border-transparent text-gray-600 hover:text-black"
              }`}
            >
              {shortLabel ? (
                <>
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                </>
              ) : (
                label
              )}
            </Link>
          ))}
        </nav>
      </div>
      <Button variant="ghost" onClick={onLogout} className="px-3" aria-label="Log out">
        <LogOut className="h-4 w-4 sm:hidden" aria-hidden="true" />
        <span className="hidden sm:inline">Logout</span>
      </Button>
    </div>
  );
};
