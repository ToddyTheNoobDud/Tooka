package managers

import (
	"errors"
	"fmt"

	"github.com/spf13/viper"
)

func CreateDefaultConfig() error {
	if err := getDefaults(); err != nil {
		return err
	}

	fmt.Println("loaded.")
	return nil
}

func getDefaults() error {
	viper.SetDefault("log.level", "info")
	viper.SetConfigName("config.default")
	viper.SetConfigType("toml")
	viper.AddConfigPath(".")

	err := viper.SafeWriteConfig()
	if err != nil {
		if _, ok := errors.AsType[viper.ConfigFileAlreadyExistsError](err); ok {
			return nil
		}
		
		return fmt.Errorf("failed to write default config: %w", err)
	}

	return nil
}
