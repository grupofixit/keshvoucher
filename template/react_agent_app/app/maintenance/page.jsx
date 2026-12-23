export const metadata = {
  title: "Maintenance",
};

export default function MaintenancePage() {
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <section className="w-full max-w-2xl bg-white border border-gray-200 rounded-2xl p-8 text-center">
        <h1 className="text-3xl md:text-4xl font-bold text-user-text mb-4">
          We are under maintenance
        </h1>
        <p className="text-user-paragraph text-base md:text-lg mb-2">
          Our service is temporarily unavailable while we perform scheduled
          updates.
        </p>
        <p className="text-user-paragraph text-sm md:text-base">
          Please check back in a few minutes.
        </p>
      </section>
    </main>
  );
}
