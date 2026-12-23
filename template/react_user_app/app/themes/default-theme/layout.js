import Cookie from "./(components)/shared/Cookie";
import Footer from "./(components)/shared/Footer";
import Header from "./(components)/shared/Header";
import ScrollToTop from "./(components)/shared/ScrollToTop";

export default function ThemeOneLayout({ children }) {
  return (
    <div className="theme-one-layout relative">
      <Header />
      <main>{children}</main>
      <Footer />
      <Cookie />
      <ScrollToTop />
    </div>
  );
}
