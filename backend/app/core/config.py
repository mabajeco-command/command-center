from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    PLAID_CLIENT_ID: str = ""
    PLAID_SANDBOX_SECRET: str = ""
    PLAID_ENV: str = "sandbox"
    DATABASE_URL: str = "sqlite:///./mabajeco.db"

    model_config = {"env_file": ".env"}


settings = Settings()
