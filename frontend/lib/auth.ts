import NextAuth from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { authApi } from "./api"
import { User } from "@/types"
import { DEMO_MODE, DEMO_USER } from "./demo/config"

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        // The demo signs everyone in as the same fictional user, with no backend to ask.
        if (DEMO_MODE) {
          return { ...DEMO_USER, accessToken: "demo-token" }
        }

        if (!credentials?.email || !credentials?.password) {
          throw new Error("Invalid credentials")
        }

        try {
          const response = await authApi.login({
            email: credentials.email as string,
            password: credentials.password as string,
          })

          const { access_token } = response.data

          // Get user data
          const userResponse = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/me`,
            {
              headers: {
                Authorization: `Bearer ${access_token}`,
              },
            }
          )

          if (!userResponse.ok) {
            throw new Error("Failed to fetch user")
          }

          const user: User = await userResponse.json()

          return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            is_active: user.is_active,
            created_at: user.created_at,
            household_name: user.household_name,
            accessToken: access_token,
          }
        } catch (error: any) {
          throw new Error(error?.response?.data?.detail || "Login failed")
        }
      },
    }),
  ],
  // The demo session only ever holds the fictional demo user and there is no backend behind it,
  // so a fixed fallback secret is safe there and keeps the deployment down to one variable.
  secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET ?? (DEMO_MODE ? "smart-budget-public-demo" : undefined),
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.accessToken = (user as any).accessToken
        token.user = user as User
      }
      return token
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken as string
      session.user = token.user as any
      return session
    },
  },
  events: {
    async signIn({ user }) {
      console.log("User signed in:", user.email)
    },
  },
})
