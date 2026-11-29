export const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
  },
  {
    path: '/recipes',
    name: 'recipes',
    component: () => import('@/views/RecipesView.vue'),
  },
  {
    path: '/recipes/create',
    name: 'recipe-create',
    component: () => import('@/views/RecipeCreateView.vue'),
  },
  {
    path: '/recipes/:id/edit',
    name: 'recipe-update',
    component: () => import('@/views/RecipeUpdateView.vue'),
  },
  {
    path: '/recipes/:id',
    name: 'recipe',
    component: () => import('@/views/RecipeView.vue'),
  },
  {
    path: '/garden',
    name: 'garden',
    component: () => import('@/views/GardenView.vue'),
  },
]

const routeTitles: Record<string, string> = {
  'home': 'Кухня и сад',
  'recipes': 'Рецепты',
  'recipe-create': 'Создать рецепт',
  'recipe-update': 'Редактировать рецепт',
  'recipe': 'Рецепт',
  'garden': 'Сад',
}

export function setDocumentTitle(routeName: string | symbol | null | undefined) {
  const title = routeName && routeTitles[String(routeName)]
  document.title = title ? `${title}` : 'Кухня и сад'
}