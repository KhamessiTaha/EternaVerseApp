import { useContext, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { Button } from "./ui/primitives";
import { APP_VERSION, APP_COMMIT, versionLabel } from "../version";

// A quiet text bar: the name in Spectral, the links in Barlow, the current
// page marked by brighter text and a thin rule beneath it.
const NavHeader = () => {
  const { user, logout, offline } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleTokenExpired = () => {
      navigate("/login");
    };

    window.addEventListener("tokenExpired", handleTokenExpired);
    return () => window.removeEventListener("tokenExpired", handleTokenExpired);
  }, [navigate]);

  const navItems = [
    // Desktop: "/" leads to the main menu, so a Home tab would be a duplicate.
    ...(offline ? [] : [{ path: "/", label: "Home", showAlways: true }]),
  ];

  const isActive = (path) => (path === "/" ? location.pathname === "/" : location.pathname.startsWith(path));

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  // The main menu is the whole screen: it has its own account line and version.
  if (location.pathname === "/menu") return null;

  const visibleItems = navItems.filter((item) => (item.showAlways || user) && (!item.showWhenLoggedIn || user));

  return (
    <header className="bg-space border-b border-hair">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-6">
          <button
            onClick={() => navigate("/")}
            className="flex items-baseline gap-2.5 focus-visible:outline focus-visible:outline-1 focus-visible:outline-hbeta"
          >
            <span className="font-serif text-[21px] text-star">EternaVerse</span>
            <span className="font-cond text-[13px] text-star-3" title={APP_COMMIT ? `build ${APP_COMMIT.slice(0, 7)}` : undefined}>
              {versionLabel(APP_VERSION)}
            </span>
          </button>

          <nav className="flex items-center gap-6 mr-auto">
            {visibleItems.map((item) => {
              const active = isActive(item.path);
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  aria-current={active ? "page" : undefined}
                  className={`py-1 font-cond text-[16px] border-b transition-colors ${
                    active ? "text-star border-star/60" : "text-star-2 border-transparent hover:text-star"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-4">
            {user ? (
              <>
                <span className="hidden sm:inline font-cond text-[15px] text-star-3">
                  {offline ? "Playing offline as " : "Signed in as "}
                  <span className="text-star">{user.username}</span>
                </span>

                {!offline && (
                  <Button variant="ghost" onClick={handleLogout} className="px-3 py-1.5">
                    Log out
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button variant="ghost" className="px-3 py-1.5" onClick={() => navigate("/register")}>
                  Register
                </Button>
                <Button variant="secondary" className="px-4 py-1.5" onClick={() => navigate("/login")}>
                  Log in
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default NavHeader;
