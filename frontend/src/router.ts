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
    path: '/notes',
    name: 'notes',
    component: () => import('@/views/NotesView.vue'),
  },
]

const routeTitles: Record<string, string> = {
  'home': 'Рецепты и заметки',
  'recipes': 'Рецепты',
  'recipe-create': 'Создать рецепт',
  'recipe-update': 'Редактировать рецепт',
  'recipe': 'Рецепт',
  'notes': 'Заметки',
}

export function setDocumentTitle(routeName: string | symbol | null | undefined) {
  const title = routeName && routeTitles[String(routeName)]
  document.title = title ? `${title}` : 'Рецепты и заметки'
}