/// <reference types="vite/client" />

declare module "electron" {
  export const app: {
    getPath(name: string): string
  }
}
