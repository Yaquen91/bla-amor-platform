// Storefront content can later be supplied by a public settings endpoint.
export const storefrontContent = {
  announcement: 'Compra mínima mayorista: 8 unidades',
  minimumUnits: 8,
  bannerInterval: 6000,
  banners: [
    {
      title: 'Nueva colección',
      description: 'Encontrá prendas para renovar tu tienda.',
      action: 'Ver colección',
      image: '/campanas/nueva-coleccion.png',
    },
    {
      title: 'Buzos',
      description: 'Modelos para sumar a tu colección de todos los días.',
      action: 'Ver buzos',
      category: 'Buzos',
    },
    {
      title: 'Jeans',
      description: 'Explorá los cortes y colores de la colección.',
      action: 'Ver jeans',
      category: 'Jeans',
    },
  ],
  featuredCategories: [] as string[],
};
