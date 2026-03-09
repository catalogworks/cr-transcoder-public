import { HASURA_GRAPHQL_ENDPOINT } from "../constants/hasura";

export const catalogHasuraAPIEndpoint = HASURA_GRAPHQL_ENDPOINT;

if (!catalogHasuraAPIEndpoint) {
  throw new Error("CATALOG_PROD_HASURA_API_ENDPOINT is not defined");
}

export interface GraphQLError<TExtensions = unknown> {
  message: string;
  locations?: { line: number; column: number }[];
  path?: string[];
  extensions?: TExtensions;
}
export interface ApiResponse<T> {
  data: T;
  errors?: GraphQLError[];
}
export const fetchFromCatalogAPI = async <T>(
  fetchOptions: RequestInit,
): Promise<ApiResponse<T>> => {
  try {
    const response = await fetch(catalogHasuraAPIEndpoint, fetchOptions);
    if (!response.ok) {
      throw new Error(
        `HTTP error during fetch from catalog API:   ${response.status}`,
      );
    }
    const data = (await response.json()) as ApiResponse<T>;
    if (data.errors) {
      const errorMessage = data.errors.map((err) => err.message).join(", ");
      throw new Error(
        `GraphQL error during fetch from catalog API: ${errorMessage}`,
      );
    }
    return data;
  } catch (error) {
    console.log(error);
    throw new Error(
      `failed to fetch from catalog api: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }
};
