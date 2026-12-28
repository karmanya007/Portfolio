/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // Addresses of the previous site.
    return [
      { source: '/projects', destination: '/#diorama', permanent: false },
      { source: '/contact', destination: '/#contact', permanent: false },
      { source: '/search', destination: '/', permanent: false },
    ];
  },
};
