//go:build !windows

package main

import "fmt"

func message(text string) { fmt.Println(text) }
