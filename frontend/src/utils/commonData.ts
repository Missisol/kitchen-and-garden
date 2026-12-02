
import type { MainMenu, Theme, LogoDataItem } from '@/@types/common'

export const mainMenu: MainMenu[] = [
  {
    name: 'Рецепты',
    path: '/recipes',
  },
  {
    name: 'Заметки',
    path: '/notes',
  },
]

export const themes: Theme[] = [
  {name: 'Светлая', value: 'light'},
  {name: 'Темная', value: 'dark'},
  {name: 'Авто', value: 'light dark'}
]

export const logoData: LogoDataItem[] = [
  {
    routeName: 'home',
    text: 'Рецепты и заметки',
    variant: 'primary',
    icon: 'IconLogo',
  },
  {
    routeName: ['recipes', 'recipe', 'recipe-create', 'recipe-update'],
    text: 'Рецепты',
    variant: 'primary',
    icon: 'IconChefhat',
  },
  {
    routeName: 'notes',
    text: 'Заметки',
    variant: 'secondary',
    icon: 'IconSprout',
  },
]